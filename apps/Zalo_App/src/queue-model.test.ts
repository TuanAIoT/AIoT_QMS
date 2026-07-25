import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { getTicketStatusLabel, groupQueueByCounters, normalizeQueueTicketStatus } from './queue-model';

const counters = [
  { serviceCounterId: 'COUNTER_10', counterObjectId: 'mongo-counter-10', counterName: 'Quầy 10', serviceId: 'svc-a', serviceName: 'Dịch vụ A' },
  { serviceCounterId: 'COUNTER_2', counterObjectId: 'mongo-counter-2', counterName: 'Quầy 2', serviceId: 'svc-a', serviceName: 'Dịch vụ A' },
  { serviceCounterId: 'COUNTER_1', counterObjectId: 'mongo-counter-1', counterName: 'Quầy 1', service: { _id: 'mongo-svc-a', idService: 'svc-a', name: 'Dịch vụ A' } },
] as const;

describe('queue grouping model', () => {
  it('sorts counters naturally and keeps counters with the same service as separate groups', () => {
    const grouped = groupQueueByCounters(counters, []);

    expect(grouped.counters.map((counter) => counter.counterName)).toEqual(['Quầy 1', 'Quầy 2', 'Quầy 10']);
    expect(grouped.counters).toHaveLength(3);
  });

  it('matches tickets by serviceCounter string, object _id and object idCounter aliases', () => {
    const grouped = groupQueueByCounters(counters, [
      { ticketId: 'ticket-a', ticketNumber: 1, status: 1, serviceCounter: 'mongo-counter-1' },
      { ticketId: 'ticket-b', ticketNumber: 2, status: 0, serviceCounter: { _id: 'mongo-counter-2' } },
      { ticketId: 'ticket-c', ticketNumber: 3, status: 'WAITING', serviceCounter: { idCounter: 'COUNTER_10' } },
    ]);

    expect(grouped.counters[0]?.callingTickets.map((ticket) => ticket.ticketId)).toEqual(['ticket-a']);
    expect(grouped.counters[1]?.waitingTickets.map((ticket) => ticket.ticketId)).toEqual(['ticket-b']);
    expect(grouped.counters[2]?.waitingTickets.map((ticket) => ticket.ticketId)).toEqual(['ticket-c']);
  });

  it('keeps tickets without counters in the unassigned group without assigning to the first counter', () => {
    const grouped = groupQueueByCounters(counters, [
      { ticketId: 'ticket-unassigned', ticketNumber: 9, status: 0, serviceCounter: null },
    ]);

    expect(grouped.counters.every((counter) => counter.waitingTickets.length === 0)).toBe(true);
    expect(grouped.unassignedTickets.map((ticket) => ticket.ticketId)).toEqual(['ticket-unassigned']);
  });

  it('maps numeric and string statuses without treating status 0 as missing', () => {
    expect(normalizeQueueTicketStatus(0)).toBe('WAITING');
    expect(normalizeQueueTicketStatus(1)).toBe('CALLING');
    expect(normalizeQueueTicketStatus(2)).toBe('FINISHED');
    expect(normalizeQueueTicketStatus(3)).toBe('CANCELLED');
    expect(normalizeQueueTicketStatus('CALLED')).toBe('CALLING');
    expect(getTicketStatusLabel(0)).toBe('Đang chờ');
    expect(getTicketStatusLabel(1)).toBe('Đang gọi');
    expect(getTicketStatusLabel(2)).toBe('Đã hoàn thành');
    expect(getTicketStatusLabel(3)).toBe('Đã hủy');
  });

  it('sorts active tickets by priority, numeric ticket number and created time', () => {
    const grouped = groupQueueByCounters([counters[0]!], [
      { ticketId: 'ticket-10', ticketNumber: 10, status: 0, priorityLevel: 0, serviceCounterId: 'COUNTER_10', createdAt: '2026-07-22T03:00:00.000Z' },
      { ticketId: 'ticket-2', ticketNumber: 2, status: 0, priorityLevel: 0, serviceCounterId: 'COUNTER_10', createdAt: '2026-07-22T01:00:00.000Z' },
      { ticketId: 'ticket-9', ticketNumber: 9, status: 0, priorityLevel: 0, serviceCounterId: 'COUNTER_10', createdAt: '2026-07-22T02:00:00.000Z' },
      { ticketId: 'ticket-priority', ticketNumber: 99, status: 0, priorityLevel: 5, serviceCounterId: 'COUNTER_10', createdAt: '2026-07-22T04:00:00.000Z' },
    ]);

    expect(grouped.counters[0]?.waitingTickets.map((ticket) => ticket.ticketId)).toEqual(['ticket-priority', 'ticket-2', 'ticket-9', 'ticket-10']);
  });

  it('does not include FINISHED or CANCELLED tickets in the active queue lists', () => {
    const grouped = groupQueueByCounters([counters[0]!], [
      { ticketId: 'ticket-called', ticketNumber: 1, status: 'CALLING', serviceCounterId: 'COUNTER_10' },
      { ticketId: 'ticket-waiting', ticketNumber: 2, status: 'WAITING', serviceCounterId: 'COUNTER_10' },
      { ticketId: 'ticket-finished', ticketNumber: 3, status: 'FINISHED', serviceCounterId: 'COUNTER_10' },
      { ticketId: 'ticket-cancelled', ticketNumber: 4, status: 'CANCELLED', serviceCounterId: 'COUNTER_10' },
    ]);

    expect(grouped.counters[0]?.callingTickets.map((ticket) => ticket.ticketId)).toEqual(['ticket-called']);
    expect(grouped.counters[0]?.waitingTickets.map((ticket) => ticket.ticketId)).toEqual(['ticket-waiting']);
    expect(grouped.counters[0]?.finishedTickets.map((ticket) => ticket.ticketId)).toEqual(['ticket-finished']);
    expect(grouped.counters[0]?.cancelledTickets.map((ticket) => ticket.ticketId)).toEqual(['ticket-cancelled']);
  });

  it('resolves service object ids from the services list and keeps unresolved counters visible', () => {
    const grouped = groupQueueByCounters([
      { serviceCounterId: 'COUNTER_1', counterName: 'Quầy 1', service: 'mongo-svc-a' },
      { serviceCounterId: 'COUNTER_2', counterName: 'Quầy 2', service: 'unknown-svc' },
    ], [], [
      { _id: 'mongo-svc-a', idService: 'svc-a', name: 'Tư Pháp - Hộ Tịch' },
    ]);

    expect(grouped.counters[0]).toEqual(expect.objectContaining({ serviceId: 'svc-a', serviceName: 'Tư Pháp - Hộ Tịch' }));
    expect(grouped.counters[1]).toEqual(expect.objectContaining({ serviceId: 'unknown-svc', serviceName: null }));
  });

  it('does not merge service-counter records with the same idCounter when backend returns different object ids', () => {
    const grouped = groupQueueByCounters([
      { _id: 'mongo-counter-a', idCounter: 'COUNTER_001', counterName: 'Quầy 1', locationId: 'AIoT000', service: 'mongo-svc-a' },
      { _id: 'mongo-counter-b', idCounter: 'COUNTER_001', counterName: 'Quầy 1', locationId: 'AIoT000', service: 'mongo-svc-b' },
      { _id: 'mongo-counter-c', idCounter: 'COUNTER_002', counterName: 'Quầy 1', locationId: 'AIoT000', service: 'mongo-svc-c' },
    ], [
      { ticketId: 'ticket-a', ticketNumber: 12, status: 1, serviceCounter: 'mongo-counter-a' },
      { ticketId: 'ticket-b', ticketNumber: 13, status: 0, serviceCounter: { _id: 'mongo-counter-b' } },
    ], [
      { _id: 'mongo-svc-a', idService: 'Demo_001', name: 'Tư Pháp - Hộ Tịch' },
      { _id: 'mongo-svc-b', idService: 'Demo_002', name: 'Thông Tin' },
      { _id: 'mongo-svc-c', idService: 'Demo_003', name: 'Dịch vụ quầy khác' },
    ]);

    expect(grouped.counters).toHaveLength(3);
    expect(grouped.counters.filter((counter) => counter.counterId === 'COUNTER_001')).toHaveLength(2);
    expect(grouped.counters.find((counter) => counter.counterObjectId === 'mongo-counter-a')?.callingTickets.map((ticket) => ticket.ticketId)).toEqual(['ticket-a']);
    expect(grouped.counters.find((counter) => counter.counterObjectId === 'mongo-counter-b')?.waitingTickets.map((ticket) => ticket.ticketId)).toEqual(['ticket-b']);
  });

  it('merges service-counter records only when they share the same backend object id', () => {
    const grouped = groupQueueByCounters([
      { _id: 'mongo-counter-a', idCounter: 'COUNTER_001', counterName: 'Quầy 1', locationId: 'AIoT000', service: 'mongo-svc-a' },
      { _id: 'mongo-counter-a', idCounter: 'COUNTER_001', counterName: 'Quầy 1', locationId: 'AIoT000', service: 'mongo-svc-b' },
    ], [], [
      { _id: 'mongo-svc-a', idService: 'Demo_001', name: 'Tư Pháp - Hộ Tịch' },
      { _id: 'mongo-svc-b', idService: 'Demo_002', name: 'Thông Tin' },
    ]);

    expect(grouped.counters).toHaveLength(1);
    expect(grouped.counters[0]?.services.map((service) => service.serviceName)).toEqual(['Tư Pháp - Hộ Tịch', 'Thông Tin']);
  });

  it('does not use serviceName or counterName as counter identity when backend ids exist', () => {
    const grouped = groupQueueByCounters([
      { _id: 'mongo-counter-a', idCounter: 'COUNTER_001', counterName: 'Quầy 1', locationId: 'AIoT000', serviceId: 'svc-a', serviceName: 'Một cửa' },
      { _id: 'mongo-counter-b', idCounter: 'COUNTER_002', counterName: 'Quầy 1', locationId: 'AIoT000', serviceId: 'svc-b', serviceName: 'Một cửa' },
    ], []);

    expect(grouped.counters).toHaveLength(2);
    expect(grouped.counters.map((counter) => counter.counterObjectId)).toEqual(['mongo-counter-a', 'mongo-counter-b']);
  });
});

describe('source hygiene', () => {
  function walkFiles(directory: string): readonly string[] {
    if (!existsSync(directory)) {
      return [];
    }
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const fullPath = join(directory, entry.name);
      return entry.isDirectory() ? walkFiles(fullPath) : [fullPath];
    });
  }

  it('does not import mock fixtures from production Zalo App source', () => {
    const productionFiles = walkFiles(join(process.cwd(), 'src')).filter((file) => /\.(ts|tsx)$/.test(file) && !/\.test\.tsx?$/.test(file));
    const combined = productionFiles.map((file) => readFileSync(file, 'utf8')).join('\n');

    expect(combined).not.toMatch(/from\s+['"][^'"]*(?:fixture|fixtures|mock-zalo-qms-server|\/mocks\/)/i);
  });

  it('does not keep real credentials or JWT values in Postman files', () => {
    const combined = walkFiles(join(process.cwd(), '..', '..', 'docs', 'postman')).map((file) => readFileSync(file, 'utf8')).join('\n');

    expect(combined).not.toMatch(/root_admin|aiot1234@|eyJ[A-Za-z0-9_-]{20,}/);
  });
});
