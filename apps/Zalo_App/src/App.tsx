import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  type QmsAreaDto,
  type QmsLocationDocumentDto,
  type QmsLocationDto,
  type QmsNotificationDto,
  type QmsProcedureDto,
  type QmsQueueStatusDto,
  type QmsServiceCounterDto,
  type QmsServiceDto,
  type QmsTicketDto,
  type QmsTicketStatus,
  createAppDataSources,
  type AppDataSources,
  QmsApiError,
} from './data-sources';
import { getTicketStatusLabel } from './queue-model';
import QRCode from './qrcode';
import { getRuntimeConfig, initializeZaloRuntime, openExternalUrl, type ZaloRuntimeState } from './runtime';
import {
  getZaloUserPrefill,
} from './zalo-user';
import './styles.css';

export const APP_NAME = 'AIoT JSC QMS';
export const APP_SUBTITLE = 'Ứng dụng đặt số và tra cứu trực tuyến';
export const ORGANIZATION_NAME = 'Công ty Cổ phần hệ thống AIoT';
export const ORGANIZATION_WEBSITE = 'https://aiots.vn';
export const ORGANIZATION_EMAIL = 'aiot@aiots.vn';
export const ORGANIZATION_HOTLINES = ['097 186 8316', '0839 799 889'] as const;
export const ORGANIZATION_ADDRESS = 'VPGD: Số A21-TT9 Đường Foresa 1 KĐT Xuân Phương, Phường Xuân Phương, Hà Nội.';

export const QUEUE_POLL_INTERVAL_MS = 3_000;
export const BOOKING_POLL_INTERVAL_MS = 5_000;
export const TOAST_AUTO_DISMISS_MS = 5_000;
const BACKEND_PENDING_MESSAGE = 'Chức năng đang được cập nhật.';
// Temporarily disabled until backend booking schedule API is available.
export const BOOKING_SCHEDULE_ENABLED = false;

type Screen = 'home' | 'locations' | 'booking' | 'current-booking' | 'history' | 'queue' | 'documents-locations' | 'documents';
type LoadingTarget = 'bootstrap' | 'locations' | 'areas' | 'services' | 'booking' | 'queue' | 'history' | 'booking-detail' | 'documents' | null;
type RetryTarget = Exclude<LoadingTarget, null>;
type RefreshMode = 'initial' | 'background';
type TimePickerMode = 'select' | 'native';
type ZaloUserInfoStatus = 'idle' | 'loading' | 'success' | 'permission-denied' | 'unsupported' | 'error';

interface UiError {
  readonly code: 'CONFIGURATION_ERROR' | 'REQUEST_ABORTED' | 'AUTH_FAILED' | 'SCHEMA_ERROR' | 'NETWORK_ERROR';
  readonly message: string;
  readonly retryTarget: RetryTarget;
}

interface LocationModel {
  readonly id: string;
  readonly backendId: string;
  readonly name: string;
  readonly address: string;
}

interface AreaModel {
  readonly id: string;
  readonly name: string;
}

interface ServiceModel {
  readonly id: string;
  readonly backendId: string;
  readonly name: string;
  readonly code: string;
  readonly areaId: string;
  readonly description: string | null;
}

interface LocationDocumentModel {
  readonly id: string;
  readonly title: string;
  readonly description: string | null;
  readonly documentType: 'LINK' | 'PDF' | 'TEXT';
  readonly url: string | null;
  readonly content: string | null;
  readonly mediaContent: string | null;
  readonly updatedAt: string;
}

interface BookingSuggestionState {
  readonly message: string;
  readonly suggestedDate: string;
  readonly suggestedTime: string;
}

const SEEN_NOTIFICATION_STORAGE_KEY = 'qms_seen_notification_ids';
const CURRENT_BOOKING_STORAGE_KEY =
  'qms_current_booking';

const TICKET_ALERT_STORAGE_KEY =
  'qms_ticket_alert_ids';

interface AppToast {
  readonly toastId: string;
  readonly title: string;
  readonly message: string;
  readonly sourceNotificationId?: string;
}

interface AppProps {
  readonly dataSources?: AppDataSources;
  readonly initializeRuntime?: () => Promise<ZaloRuntimeState>;
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isSafeExternalUrl(value: string | null | undefined): value is string {
  if (!hasText(value)) {
    return false;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Không xác định'
    : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}
function formatTicketNumber(
  value: string,
): string {
  const normalized = value.trim();

  /*
   * Chỉ thêm số 0 cho số phiếu thuần số.
   * A001 hoặc mã có chữ được giữ nguyên.
   */
  if (!/^\d+$/.test(normalized)) {
    return normalized;
  }

  return normalized.padStart(3, '0');
}

function formatTicketDateTime(
  value: string,
): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Không xác định';
  }

  const parts = new Intl.DateTimeFormat(
    'vi-VN',
    {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour12: false,
      timeZone: 'Asia/Ho_Chi_Minh',
    },
  ).formatToParts(date);

  const getPart = (
    type: Intl.DateTimeFormatPartTypes,
  ): string =>
    parts.find(
      (part) => part.type === type,
    )?.value ?? '';

  return [
    `${getPart('hour')}:${getPart(
      'minute',
    )}:${getPart('second')}`,
    `${getPart('day')}/${getPart(
      'month',
    )}/${getPart('year')}`,
  ].join(' ');
}

function formatBookingSlot(bookingDate: string, bookingTime: string): string {
  return `${bookingDate} ${bookingTime}`;
}

function toLocalDateValue(date: Date): string {
  return [
    String(date.getFullYear()),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}
const QMS_TIME_ZONE = 'Asia/Ho_Chi_Minh';

function getBusinessDate(
  value: Date | string,
): string | null {
  const date =
    value instanceof Date
      ? value
      : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat(
    'en-CA',
    {
      timeZone: QMS_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    },
  ).format(date);
}

function isBookingFromPreviousDay(
  booking: Partial<QmsTicketDto>,
): boolean {
  const today = getBusinessDate(new Date());

  /*
   * Phiếu lấy số trực tiếp: ưu tiên createdAt.
   * Nếu server không trả createdAt thì dùng bookingDate.
   */
  const ticketDate = hasText(booking.createdAt)
    ? getBusinessDate(booking.createdAt)
    : hasText(booking.bookingDate)
      ? booking.bookingDate
      : null;

  return (
    today !== null &&
    ticketDate !== null &&
    ticketDate < today
  );
}

const BOOKING_START_HOUR = 6;
const BOOKING_END_HOUR = 20;
const BOOKING_END_MINUTE = 55;
const BOOKING_TIME_STEP_MINUTES = 5;
const BOOKING_LEAD_MINUTES = 0;
const BOOKING_START_MINUTES = BOOKING_START_HOUR * 60;
const BOOKING_END_MINUTES = (BOOKING_END_HOUR * 60) + BOOKING_END_MINUTE;

function formatTimeValue(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function parseTimeValue(value: string): number | null {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    return null;
  }
  const [hourText, minuteText] = value.split(':');
  return (Number.parseInt(hourText ?? '', 10) * 60) + Number.parseInt(minuteText ?? '', 10);
}

function roundUpToStep(totalMinutes: number, stepMinutes: number): number {
  return Math.ceil(totalMinutes / stepMinutes) * stepMinutes;
}

function getEarliestBookingMinutes(bookingDate: string, now = new Date()): number | null {
  if (bookingDate !== toLocalDateValue(now)) {
    return BOOKING_START_MINUTES;
  }
  const roundedLeadMinutes = roundUpToStep((now.getHours() * 60) + now.getMinutes() + BOOKING_LEAD_MINUTES, BOOKING_TIME_STEP_MINUTES);
  const earliestMinutes = Math.max(BOOKING_START_MINUTES, roundedLeadMinutes);
  return earliestMinutes > BOOKING_END_MINUTES ? null : earliestMinutes;
}

function getNextBookingSlot(now = new Date()): { readonly bookingDate: string; readonly bookingTime: string } {
  const todayValue = toLocalDateValue(now);
  const earliestToday = getEarliestBookingMinutes(todayValue, now);
  if (earliestToday !== null) {
    return { bookingDate: todayValue, bookingTime: formatTimeValue(earliestToday) };
  }
  const nextDate = new Date(now);
  nextDate.setDate(now.getDate() + 1);
  return { bookingDate: toLocalDateValue(nextDate), bookingTime: formatTimeValue(BOOKING_START_MINUTES) };
}

function getBookingTimeValidationMessage(bookingDate: string, bookingTime: string, now = new Date()): string | null {
  const parsedMinutes = parseTimeValue(bookingTime);
  if (parsedMinutes === null || parsedMinutes < BOOKING_START_MINUTES || parsedMinutes > BOOKING_END_MINUTES) {
    return 'Vui lòng chọn giờ đặt số trong khung 06:00 - 20:55.';
  }
  const earliestMinutes = getEarliestBookingMinutes(bookingDate, now);
  if (earliestMinutes !== null && bookingDate === toLocalDateValue(now) && parsedMinutes < earliestMinutes) {
    return 'Vui lòng chọn thời gian sau thời điểm hiện tại ít nhất 5 phút.';
  }
  return null;
}

function isBookingTimeValid(bookingDate: string, bookingTime: string, now = new Date()): boolean {
  return getBookingTimeValidationMessage(bookingDate, bookingTime, now) === null;
}
void isBookingTimeValid;

function getStrictBookingTimeValidationMessage(bookingDate: string, bookingTime: string, now = new Date()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate)) {
    return 'Vui lòng chọn ngày đặt số hợp lệ.';
  }
  const requestedDate = new Date(`${bookingDate}T00:00:00`);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (Number.isNaN(requestedDate.getTime()) || requestedDate < today) {
    return 'Vui lòng chọn ngày đặt số từ hôm nay trở đi.';
  }
  const parsedMinutes = parseTimeValue(bookingTime);
  if (
    parsedMinutes === null ||
    parsedMinutes < BOOKING_START_MINUTES ||
    parsedMinutes > BOOKING_END_MINUTES ||
    parsedMinutes % BOOKING_TIME_STEP_MINUTES !== 0
  ) {
    return 'Vui lòng chọn giờ đặt số trong khung 06:00 - 20:55.';
  }
  const earliestMinutes = getEarliestBookingMinutes(bookingDate, now);
  if (earliestMinutes !== null && bookingDate === toLocalDateValue(now) && parsedMinutes < earliestMinutes) {
    return 'Vui lòng chọn thời gian từ thời điểm hiện tại trở đi theo mốc 5 phút.';
  }
  return null;
}

function isStrictBookingTimeValid(bookingDate: string, bookingTime: string, now = new Date()): boolean {
  return getStrictBookingTimeValidationMessage(bookingDate, bookingTime, now) === null;
}

function clampBookingSelection(bookingDate: string, bookingTime: string, now = new Date()): { readonly bookingDate: string; readonly bookingTime: string } {
  const defaultSlot = getNextBookingSlot(now);
  const parsedMinutes = parseTimeValue(bookingTime);

  if (parsedMinutes === null) {
    return bookingDate === defaultSlot.bookingDate
      ? defaultSlot
      : { bookingDate, bookingTime: formatTimeValue(BOOKING_START_MINUTES) };
  }

  if (bookingDate === toLocalDateValue(now)) {
    const earliestMinutes = getEarliestBookingMinutes(bookingDate, now);
    if (earliestMinutes === null) {
      return defaultSlot;
    }
    const clampedMinutes = Math.min(BOOKING_END_MINUTES, Math.max(earliestMinutes, parsedMinutes));
    return { bookingDate, bookingTime: formatTimeValue(clampedMinutes) };
  }

  const clampedMinutes = Math.min(BOOKING_END_MINUTES, Math.max(BOOKING_START_MINUTES, parsedMinutes));
  return { bookingDate, bookingTime: formatTimeValue(clampedMinutes) };
}

function getMinBookingTime(bookingDate: string, now = new Date()): string {
  const earliestMinutes = getEarliestBookingMinutes(bookingDate, now);
  if (earliestMinutes === null) {
    return formatTimeValue(BOOKING_END_MINUTES);
  }
  return formatTimeValue(earliestMinutes);
}

function formatBookingSuggestionDate(bookingDate: string): string {
  const [year, month, day] = bookingDate.split('-');
  if (year === undefined || month === undefined || day === undefined) {
    return bookingDate;
  }
  return `${day}/${month}`;
}

function getSuggestedBookingSlot(
  bookingDate: string,
  bookingTime: string,
  now = new Date(),
): { readonly bookingDate: string; readonly bookingTime: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate)) {
    return getNextBookingSlot(now);
  }

  const requestedDate = new Date(`${bookingDate}T00:00:00`);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (Number.isNaN(requestedDate.getTime()) || requestedDate < today) {
    return getNextBookingSlot(now);
  }

  const parsedMinutes = parseTimeValue(bookingTime);
  if (parsedMinutes === null) {
    const earliestMinutes = getEarliestBookingMinutes(bookingDate, now);
    return earliestMinutes === null
      ? getNextBookingSlot(now)
      : { bookingDate, bookingTime: formatTimeValue(earliestMinutes) };
  }

  const roundedMinutes = Math.min(
    BOOKING_END_MINUTES,
    Math.max(BOOKING_START_MINUTES, roundUpToStep(parsedMinutes, BOOKING_TIME_STEP_MINUTES)),
  );
  const earliestMinutes = getEarliestBookingMinutes(bookingDate, now);
  if (earliestMinutes === null) {
    return getNextBookingSlot(now);
  }

  return {
    bookingDate,
    bookingTime: formatTimeValue(
      bookingDate === toLocalDateValue(now) ? Math.max(roundedMinutes, earliestMinutes) : roundedMinutes,
    ),
  };
}

function buildBookingSuggestionState(
  bookingDate: string,
  bookingTime: string,
  now = new Date(),
): BookingSuggestionState | null {
  if (getBookingTimeValidationMessage(bookingDate, bookingTime, now) === null) {
    return null;
  }
  const suggestion = getSuggestedBookingSlot(bookingDate, bookingTime, now);
  if (suggestion === null) {
    return null;
  }
  return {
    message: `Thời gian đã chọn không hợp lệ. Bạn có muốn chuyển sang ${suggestion.bookingTime} ngày ${formatBookingSuggestionDate(suggestion.bookingDate)} không?`,
    suggestedDate: suggestion.bookingDate,
    suggestedTime: suggestion.bookingTime,
  };
}

function mapLocation(dto: QmsLocationDto): LocationModel {
  return {
    id: dto.locationId.trim(),
    backendId: (dto.organizationId ?? dto.locationId).trim(),
    name: dto.locationName.trim(),
    address: dto.address.trim(),
  };
}

function mapService(dto: QmsServiceDto): ServiceModel {
  return { id: dto.serviceId.trim(), backendId: (dto.backendServiceId ?? dto.serviceId).trim(), name: dto.serviceName.trim(), code: dto.serviceCode.trim(), areaId: dto.areaId.trim(), description: dto.description };
}

function mapLocationDocument(dto: QmsLocationDocumentDto): LocationDocumentModel {
  return {
    id: dto.documentId.trim(),
    title: dto.title.trim(),
    description: dto.description,
    documentType: dto.documentType,
    url: dto.url,
    content: dto.content,
    mediaContent: dto.mediaContent ?? null,
    updatedAt: dto.updatedAt,
  };
}

function isImageMediaUrl(value: string): boolean {
  return /\.(?:png|jpe?g|gif|webp|svg)(?:[?#].*)?$/i.test(value);
}

function isVideoMediaUrl(value: string): boolean {
  return /\.(?:mp4|webm|ogg)(?:[?#].*)?$/i.test(value);
}

function mergeTicketStatus(
  current: QmsTicketDto,
  refreshed: QmsTicketDto,
): QmsTicketDto {
  return {
    ...current,
    ...refreshed,

    ticketId: hasText(refreshed.ticketId)
      ? refreshed.ticketId
      : current.ticketId,

    ticketNumber: hasText(refreshed.ticketNumber)
      ? refreshed.ticketNumber
      : current.ticketNumber,

    locationId: hasText(refreshed.locationId)
      ? refreshed.locationId
      : current.locationId,

    locationName: hasText(refreshed.locationName)
      ? refreshed.locationName
      : current.locationName,

    areaId: hasText(refreshed.areaId)
      ? refreshed.areaId
      : current.areaId,

    areaName: hasText(refreshed.areaName)
      ? refreshed.areaName
      : current.areaName,

    serviceId: hasText(refreshed.serviceId)
      ? refreshed.serviceId
      : current.serviceId,

    serviceName: hasText(refreshed.serviceName)
      ? refreshed.serviceName
      : current.serviceName,

    fullName: hasText(refreshed.fullName)
      ? refreshed.fullName
      : current.fullName,

    bookingDate: hasText(refreshed.bookingDate)
      ? refreshed.bookingDate
      : current.bookingDate,

    bookingTime: hasText(refreshed.bookingTime)
      ? refreshed.bookingTime
      : current.bookingTime,

    createdAt: hasText(refreshed.createdAt)
      ? refreshed.createdAt
      : current.createdAt,

    updatedAt: hasText(refreshed.updatedAt)
      ? refreshed.updatedAt
      : current.updatedAt,

    checkInExpiresAt: hasText(refreshed.checkInExpiresAt)
      ? refreshed.checkInExpiresAt
      : current.checkInExpiresAt,

    qrPayload: hasText(refreshed.qrPayload)
      ? refreshed.qrPayload
      : current.qrPayload,

    canCancel: refreshed.canCancel,

    /*
     * Mảng rỗng từ server là dữ liệu hợp lệ:
     * nghĩa là không còn phiếu chờ trước.
     */
    previousWaitingTickets:
      refreshed.previousWaitingTickets,

    /*
     * Số điện thoại chỉ tồn tại trong phiên frontend.
     * Response ticket-status không được làm mất field này.
     */
    ...(hasText(current.submittedPhoneNumber)
      ? {
          submittedPhoneNumber:
            current.submittedPhoneNumber,
        }
      : {}),

    ...(hasText(refreshed.counterObjectId)
      ? {
          counterObjectId:
            refreshed.counterObjectId,
        }
      : hasText(current.counterObjectId)
        ? {
            counterObjectId:
              current.counterObjectId,
          }
        : {}),

    ...(hasText(refreshed.counterId)
      ? {
          counterId: refreshed.counterId,
        }
      : hasText(current.counterId)
        ? {
            counterId: current.counterId,
          }
        : {}),

    ...(hasText(refreshed.counterName)
      ? {
          counterName: refreshed.counterName,
        }
      : hasText(current.counterName)
        ? {
            counterName: current.counterName,
          }
        : {}),

    ...(refreshed.currentNumber !== undefined
      ? {
          currentNumber: refreshed.currentNumber,
        }
      : current.currentNumber !== undefined
        ? {
            currentNumber: current.currentNumber,
          }
        : {}),

    ...(refreshed.waitingCount !== undefined
      ? {
          waitingCount: refreshed.waitingCount,
        }
      : current.waitingCount !== undefined
        ? {
            waitingCount: current.waitingCount,
          }
        : {}),

    ...(refreshed.priorityLevel !== undefined
      ? {
          priorityLevel: refreshed.priorityLevel,
        }
      : current.priorityLevel !== undefined
        ? {
            priorityLevel: current.priorityLevel,
          }
        : {}),
  };
}
interface CounterTicketNumberModel {
  readonly ticketId: string;
  readonly ticketNumber: string;
  readonly status: QmsTicketStatus;
  readonly isCurrentUser: boolean;
}


function getCounterTicketNumbers(
  ticket: QmsTicketDto,
): readonly CounterTicketNumberModel[] {
  const previousTickets =
    ticket.previousWaitingTickets
      .filter(
        (previousTicket) =>
          previousTicket.status === 'WAITING' &&
          hasText(previousTicket.ticketNumber),
      )
      .map(
        (
          previousTicket,
        ): CounterTicketNumberModel => ({
          ticketId: previousTicket.ticketId,
          ticketNumber:
            previousTicket.ticketNumber,
          status: previousTicket.status,
          isCurrentUser: false,
        }),
      );

  const currentTicket = hasText(ticket.ticketNumber)
    ? [
        {
          ticketId: ticket.ticketId,
          ticketNumber: ticket.ticketNumber,
          status: ticket.status,
          isCurrentUser: true,
        } satisfies CounterTicketNumberModel,
      ]
    : [];

  return [...previousTickets, ...currentTicket].filter(
    (item, index, items) =>
      items.findIndex(
        (candidate) =>
          candidate.ticketId === item.ticketId,
      ) === index,
  );
}

function getWaitingBeforeCount(
  ticket: QmsTicketDto,
): number {
  return ticket.previousWaitingTickets.filter(
    (previousTicket) =>
      previousTicket.status === 'WAITING',
  ).length;
}

function mapApiError(error: unknown, retryTarget: RetryTarget): UiError {
  if (error instanceof QmsApiError) {
    if (error.serverCode === 'BACKEND_NOT_SUPPORTED') {
      return { code: 'CONFIGURATION_ERROR', message: BACKEND_PENDING_MESSAGE, retryTarget };
    }
    if (error.serverCode === 'BACKEND_FORBIDDEN') {
      return { code: 'CONFIGURATION_ERROR', message: 'Tài khoản chưa được cấp quyền truy cập dữ liệu.', retryTarget };
    }
    if (error.kind === 'CONFIGURATION_ERROR') {
      return { code: 'CONFIGURATION_ERROR', message: error.message, retryTarget };
    }
    if (error.kind === 'REQUEST_ABORTED') {
      return { code: 'REQUEST_ABORTED', message: error.message, retryTarget };
    }
    if (error.kind === 'HTTP_ERROR' && error.serverCode === 'ACTIVE_BOOKING_EXISTS') {
      return {
        code: 'NETWORK_ERROR',
        message: 'Bạn đã có số đang hoạt động tại đơn vị này. Vui lòng chờ cán bộ tại quầy gọi số.',
        retryTarget,
      };
    }
    if (error.kind === 'INVALID_RESPONSE') {
      return { code: 'SCHEMA_ERROR', message: 'Không tải được dữ liệu.', retryTarget };
    }
    if (error.kind === 'HTTP_ERROR' && hasText(error.message)) {
      return { code: 'NETWORK_ERROR', message: error.message, retryTarget };
    }
    return { code: 'NETWORK_ERROR', message: 'Không thể kết nối đến máy chủ. Vui lòng thử lại.', retryTarget };
  }
  return { code: 'NETWORK_ERROR', message: 'Không tải được dữ liệu.', retryTarget };
}

function clearAbortController(controllerRef: { current: AbortController | null }): void {
  controllerRef.current?.abort();
  controllerRef.current = null;
}

function loadSeenNotificationIds(): Set<string> {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return new Set();
  }
  try {
    const rawValue = window.localStorage.getItem(SEEN_NOTIFICATION_STORAGE_KEY);
    if (rawValue === null) {
      return new Set();
    }
    const parsed = JSON.parse(rawValue) as unknown;
    return Array.isArray(parsed) ? new Set(parsed.filter(hasText)) : new Set();
  } catch {
    return new Set();
  }
}

function persistSeenNotificationIds(ids: ReadonlySet<string>): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(SEEN_NOTIFICATION_STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    // Ignore localStorage write failures in the mock UI.
  }
}
function isTerminalTicketStatus(
  status: string,
): boolean {
  return [
    'COMPLETED',
    'FINISHED',
    'EXPIRED',
  ].includes(status);
}
function isBookingForLocation(
  booking: QmsTicketDto | null,
  location: LocationModel | null,
): booking is QmsTicketDto {
  if (
    booking === null ||
    location === null ||
    isTerminalTicketStatus(booking.status)
  ) {
    return false;
  }

  return (
    booking.locationId === location.id ||
    booking.locationId === location.backendId
  );
}
function loadPersistedCurrentBooking():
  QmsTicketDto | null {
  if (
    typeof window === 'undefined' ||
    typeof window.localStorage === 'undefined'
  ) {
    return null;
  }

  try {
    const rawValue = window.localStorage.getItem(
      CURRENT_BOOKING_STORAGE_KEY,
    );

    if (rawValue === null) {
      return null;
    }

    const parsed = JSON.parse(rawValue) as unknown;

    if (
      typeof parsed !== 'object' ||
      parsed === null
    ) {
      return null;
    }

    const candidate =
      parsed as Partial<QmsTicketDto>;
      if (isBookingFromPreviousDay(candidate)) {
        window.localStorage.removeItem(
          CURRENT_BOOKING_STORAGE_KEY,
        );
        return null;
      }
    const sanitizedCandidate = {
      ...candidate,
    };

    delete sanitizedCandidate
      .submittedPhoneNumber;

    if (
      !hasText(candidate.ticketId) ||
      !hasText(candidate.locationId)
    ) {
      return null;
    }
    const validStatuses:
      readonly QmsTicketStatus[] = [
        'WAITING',
        'CALLING',
        'CALLED',
        'SERVING',
        'FINISHED',
        'COMPLETED',
        'CANCELLED',
        'EXPIRED',
        'UNKNOWN',
      ];

    const restoredStatus =
      validStatuses.includes(
        candidate.status as QmsTicketStatus,
      )
        ? candidate.status as QmsTicketStatus
        : 'UNKNOWN';
    return {
      ...sanitizedCandidate,
      ticketId: candidate.ticketId,
      ticketNumber: hasText(candidate.ticketNumber)
        ? candidate.ticketNumber
        : '',
      locationId: candidate.locationId,
      locationName: hasText(candidate.locationName)
        ? candidate.locationName
        : '',
      areaId: hasText(candidate.areaId)
        ? candidate.areaId
        : '',
      areaName: hasText(candidate.areaName)
        ? candidate.areaName
        : '',
      serviceId: hasText(candidate.serviceId)
        ? candidate.serviceId
        : '',
      serviceName: hasText(candidate.serviceName)
        ? candidate.serviceName
        : '',
      fullName: hasText(candidate.fullName)
        ? candidate.fullName
        : '',
      bookingDate: hasText(candidate.bookingDate)
        ? candidate.bookingDate
        : '',
      bookingTime: hasText(candidate.bookingTime)
        ? candidate.bookingTime
        : '',
      status: restoredStatus,
      createdAt: hasText(candidate.createdAt)
        ? candidate.createdAt
        : '',
      updatedAt: hasText(candidate.updatedAt)
        ? candidate.updatedAt
        : '',
      checkInExpiresAt:
        hasText(candidate.checkInExpiresAt)
          ? candidate.checkInExpiresAt
          : '',
      qrPayload: hasText(candidate.qrPayload)
        ? candidate.qrPayload
        : '',
      canCancel:
        candidate.canCancel === true,
      previousWaitingTickets:
        Array.isArray(
          candidate.previousWaitingTickets,
        )
          ? candidate.previousWaitingTickets
          : [],
    };
  } catch {
    return null;
  }
}

function persistCurrentBooking(
  booking: QmsTicketDto | null,
): void {
  if (
    typeof window === 'undefined' ||
    typeof window.localStorage === 'undefined'
  ) {
    return;
  }

  try {
    if (
      booking === null ||
      isTerminalTicketStatus(booking.status)
    ) {
      window.localStorage.removeItem(
        CURRENT_BOOKING_STORAGE_KEY,
      );
      return;
    }

    /*
     * Không lưu submittedPhoneNumber vì số điện thoại
     * vẫn phải là dữ liệu chỉ tồn tại trong phiên.
     */
    const {
      submittedPhoneNumber: _submittedPhoneNumber,
      ...persistedBooking
    } = booking;

    window.localStorage.setItem(
      CURRENT_BOOKING_STORAGE_KEY,
      JSON.stringify(persistedBooking),
    );
  } catch {
    // Không làm hỏng ứng dụng khi storage bị chặn.
  }
}

function loadTicketAlertIds(): Set<string> {
  if (
    typeof window === 'undefined' ||
    typeof window.localStorage === 'undefined'
  ) {
    return new Set();
  }

  try {
    const rawValue = window.localStorage.getItem(
      TICKET_ALERT_STORAGE_KEY,
    );

    const parsed =
      rawValue === null
        ? []
        : JSON.parse(rawValue);

    return Array.isArray(parsed)
      ? new Set(parsed.filter(hasText))
      : new Set();
  } catch {
    return new Set();
  }
}

function persistTicketAlertIds(
  ids: ReadonlySet<string>,
): void {
  if (
    typeof window === 'undefined' ||
    typeof window.localStorage === 'undefined'
  ) {
    return;
  }

  try {
    window.localStorage.setItem(
      TICKET_ALERT_STORAGE_KEY,
      JSON.stringify([...ids]),
    );
  } catch {
    // Bỏ qua lỗi localStorage.
  }
}
function getNotificationTitle(notification: QmsNotificationDto): string {
  if (notification.reason === 'CALLED') {
    return 'Đã đến lượt';
  }
  if (notification.reason === 'NEAR_TURN_TIME') {
    return 'Sắp đến giờ hẹn';
  }
  return 'Sắp đến lượt';
}

function isModalNotification(
  _notification: QmsNotificationDto,
): boolean {
  return false;
}

function toToastModel(notification: QmsNotificationDto): AppToast {
  return {
    toastId: `notification-${notification.notificationId}`,
    title: getNotificationTitle(notification),
    message: notification.message,
    sourceNotificationId: notification.notificationId,
  };
}

function useAutoRefresh(
  enabled: boolean,
  intervalMs: number,
  onRefresh: () => void,
): void {
  const refreshRef = useRef(onRefresh);

  useEffect(() => {
    refreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const runRefresh = (): void => {
      refreshRef.current();
    };

    runRefresh();

    const intervalId = window.setInterval(
      runRefresh,
      intervalMs,
    );

    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'visible') {
        runRefresh();
      }
    };

    const handleFocus = (): void => {
      runRefresh();
    };

    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange,
    );

    window.addEventListener(
      'focus',
      handleFocus,
    );

    return () => {
      window.clearInterval(intervalId);

      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange,
      );

      window.removeEventListener(
        'focus',
        handleFocus,
      );
    };
  }, [enabled, intervalMs]);
}

const HOME_ACTION_ICONS = {
  booking: '/icons/booking.svg',
  history: '/icons/booked-ticket.svg',
  queue: '/icons/queue-status.svg',
  documents: '/icons/documents.svg',
  portal: '/icons/public-service.svg',
} as const;

function MenuIcon({ type }: { readonly type: keyof typeof HOME_ACTION_ICONS }) {
  return (
    <span className="home-action-icon">
      <img src={HOME_ACTION_ICONS[type]} alt="" aria-hidden="true" />
    </span>
  );
}

type DocumentsTab = 'documents' | 'procedures';

function BackIcon() {
  return <img className="back-button-icon" src="/icons/back.svg" alt="" aria-hidden="true" />;
}

function HomeBannerV2({
  onGoBooking,
  onGoHistory,
  onGoQueue,
  onGoDocuments,
  onOpenNationalPortal,
  onOpenWebsite,
  externalLinkErrorMessage,
  onDismissExternalLinkError,
}: {
  readonly onGoBooking: () => void;
  readonly onGoHistory: () => void;
  readonly onGoQueue: () => void;
  readonly onGoDocuments: () => void;
  readonly onOpenNationalPortal: () => void;
  readonly onOpenWebsite: () => void;
  readonly externalLinkErrorMessage: string | null;
  readonly onDismissExternalLinkError: () => void;
}) {
  return (
    <section className="home-screen">
      <header className="hero-banner">
        <div className="hero-copy">
          <h1>{APP_NAME}</h1>
          <p className="hero-subtitle">{APP_SUBTITLE}</p>
        </div>
        <img className="hero-logo" src="/branding/aiot-logo.png" alt="Logo AIoT" />
      </header>
      <section className="menu-grid">
        <button type="button" className="menu-card" onClick={onGoBooking}><span className="menu-card-heading"><MenuIcon type="booking" /><strong>Đặt số trực tuyến</strong></span><span>Chọn đơn vị và dịch vụ</span></button>
        <button type="button" className="menu-card" onClick={onGoHistory}><span className="menu-card-heading"><MenuIcon type="history" /><strong>Số đã đặt</strong></span><span>Xem phiếu bạn đã đặt</span></button>
        <button type="button" className="menu-card" onClick={onGoQueue}><span className="menu-card-heading"><MenuIcon type="queue" /><strong>Tình hình số thứ tự</strong></span><span>Theo dõi số của bạn</span></button>
        <button type="button" className="menu-card" onClick={onGoDocuments}><span className="menu-card-heading"><MenuIcon type="documents" /><strong>Xem tài liệu của đơn vị</strong></span><span>Hướng dẫn hồ sơ, biểu mẫu và tài liệu liên quan</span></button>
        <button type="button" className="menu-card" onClick={onOpenNationalPortal}><span className="menu-card-heading"><MenuIcon type="portal" /><strong>Cổng dịch vụ công quốc gia</strong></span><span>Mở trang Dịch vụ công trong ứng dụng</span></button>
      </section>
      {externalLinkErrorMessage === null ? null : <BookingToast message={externalLinkErrorMessage} onClose={onDismissExternalLinkError} />}
      <section className="section-block">
        <article className="contact-card">
          <div className="contact-header">
            <strong>{ORGANIZATION_NAME}</strong>
            <img className="company-logo" src="/branding/aiot-logo.png" alt="Logo AIoT" />
          </div>
          <div className="contact-copy">
            <p>Website: <button type="button" className="plain-contact-button" onClick={onOpenWebsite}>{ORGANIZATION_WEBSITE}</button></p>
            <p>Email: <a className="plain-contact-link" href={`mailto:${ORGANIZATION_EMAIL}`}>{ORGANIZATION_EMAIL}</a></p>
            <p className="contact-full-line">Hotline/Zalo:{' '}{ORGANIZATION_HOTLINES.map((phone, index) => <span key={phone}>{index > 0 ? ' | ' : ''}<a className="plain-contact-link" href={`tel:${phone.replace(/\s+/g, '')}`}>{phone}</a></span>)}</p>
            <p className="contact-full-line">{ORGANIZATION_ADDRESS}</p>
          </div>
        </article>
      </section>
    </section>
  );
}

function SectionTitle({ title, subtitle }: { readonly title: string; readonly subtitle?: string }) {
  return (
    <div className="section-heading">
      <div>
        {subtitle === undefined ? null : <p className="section-kicker">{subtitle}</p>}
        <h2>{title}</h2>
      </div>
    </div>
  );
}

function ErrorBanner({ error, onRetry }: { readonly error: UiError; readonly onRetry: () => void }) {
  return (
    <section className="error-banner" role="alert">
      <strong>
        {error.code === 'CONFIGURATION_ERROR'
          ? (error.message === 'Không thể đăng nhập máy chủ.' ? 'Không thể đăng nhập máy chủ' : 'Không tải được dữ liệu')
          : error.code === 'REQUEST_ABORTED'
            ? 'Yêu cầu đã bị hủy'
            : error.code === 'AUTH_FAILED'
              ? 'Xác thực không thành công'
              : error.code === 'SCHEMA_ERROR'
                ? 'Không tải được dữ liệu'
                : 'Không thể kết nối đến máy chủ'}
      </strong>
      <p>{error.message}</p>
      <button type="button" onClick={onRetry}>Thử lại</button>
    </section>
  );
}

function BookingToast({
  message,
  onClose,
}: {
  readonly message: string;
  readonly onClose: () => void;
}) {
  return (
    <section className="booking-toast" role="alert" aria-live="assertive">
      <p>{message}</p>
      <button type="button" className="booking-toast-close" onClick={onClose}>Đóng</button>
    </section>
  );
}

function BookingSuggestionModal({
  suggestion,
  onAccept,
  onDismiss,
}: {
  readonly suggestion: BookingSuggestionState;
  readonly onAccept: () => void;
  readonly onDismiss: () => void;
}) {
  return (
    <section className="booking-modal-backdrop" role="presentation">
      <div className="booking-modal" role="alertdialog" aria-modal="true" aria-labelledby="booking-suggestion-title">
        <h2 id="booking-suggestion-title">Đề xuất thời gian đặt số</h2>
        <p>{suggestion.message}</p>
        <div className="booking-modal-actions">
          <button type="button" className="secondary-button booking-modal-button" onClick={onDismiss}>Chọn lại</button>
          <button type="button" className="primary-button booking-modal-button" onClick={onAccept}>Dùng giờ đề xuất</button>
        </div>
      </div>
    </section>
  );
}

function NotificationPopup({
  notification,
  onDismiss,
}: {
  readonly notification: QmsNotificationDto;
  readonly onDismiss: () => void;
}) {
  const title = getNotificationTitle(notification);
  return (
    <section className="booking-modal-backdrop" role="presentation">
      <div className="booking-modal notification-modal" role="alertdialog" aria-modal="true" aria-labelledby="notification-popup-title">
        <p className="notification-modal-kicker">Thông báo mới</p>
        <h2 id="notification-popup-title">{title}</h2>
        <p>{notification.message}</p>
        <div className="notification-meta">{formatDateTime(notification.createdAt)}</div>
        <div className="booking-modal-actions notification-modal-actions">
          <button type="button" className="primary-button booking-modal-button" onClick={onDismiss}>Đã hiểu</button>
        </div>
      </div>
    </section>
  );
}

function NotificationToast({
  toast,
  onDismiss,
}: {
  readonly toast: AppToast;
  readonly onDismiss: (
    toastId: string,
  ) => void;
}) {
  useEffect(() => {
    const timeoutId = window.setTimeout(
      () => {
        onDismiss(toast.toastId);
      },
      TOAST_AUTO_DISMISS_MS,
    );

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [
    onDismiss,
    toast.toastId,
  ]);

  const urgent =
    toast.title === 'Đã đến lượt';

  return (
    <article
      className="notification-toast"
      role={urgent ? 'alert' : 'status'}
      aria-live={
        urgent ? 'assertive' : 'polite'
      }
    >
      <div className="notification-toast-copy">
        <strong>{toast.title}</strong>
        <p>{toast.message}</p>
      </div>

      <button
        type="button"
        className="notification-toast-close"
        aria-label={`Đóng ${toast.title}`}
        onClick={() =>
          onDismiss(toast.toastId)
        }
      >
        ×
      </button>
    </article>
  );
}

function LoadingState({ label }: { readonly label: string }) {
  return <section className="loading-card" role="status" aria-live="polite"><p>{label}</p></section>;
}

function FeatureUnavailableScreen({
  title,
  subtitle,
  onBack,
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly onBack: () => void;
}) {
  return (
    <section className="flow-screen">
      <header className="screen-header">
        <button type="button" className="back-button" onClick={onBack} aria-label="Quay lại"><BackIcon /></button>
        <div>
          <p className="screen-title">{title}</p>
          <h1>{subtitle ?? 'Chức năng đang được cập nhật'}</h1>
          <p>{BACKEND_PENDING_MESSAGE}</p>
        </div>
      </header>
      <article className="empty-card">
        <p>{BACKEND_PENDING_MESSAGE}</p>
      </article>
    </section>
  );
}

function SyncNote({ message }: { readonly message: string }) {
  return <p className="sync-note" role="status">{message}</p>;
}

function LocationPicker({
  locations,
  onSelect,
}: {
  readonly locations: readonly LocationModel[];
  readonly onSelect: (location: LocationModel) => void;
}) {
  return (
    <section className="section-block">
      <SectionTitle title="Chọn đơn vị" />
      {locations.length === 0 ? <article className="empty-card"><p>Chưa có dữ liệu.</p></article> : null}
      <div className="location-list">
        {locations.map((location) => (
          <button key={location.id} type="button" className="location-card" onClick={() => onSelect(location)}>
            <span className="location-copy">
              <strong>{location.name}</strong>
              {hasText(location.address) ? <span>{location.address}</span> : null}
            </span>
            <span className="location-arrow" aria-hidden="true">›</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function BookingScreen({
  location,
  services,
  activeBooking,
  selectedServiceId,
  fullName,
  phoneNumber,
  dateOfBirth,
  bookingDate,
  bookingTime,
  loadingService,
  submitting,
  cancellingBooking,
  serviceError,
  userInfoStatus,
  userInfoMessage,
  bookingToastMessage,
  onBack,
  onSelectService,
  onFullNameChange,
  onPhoneNumberChange,
  onDateOfBirthChange,
  onRequestUserInfo,
  onBookingDateChange,
  onBookingTimeChange,
  onCancelActiveBooking,
  onDismissBookingToast,
  onSubmit,
  onRetry,
}: {
  readonly location: LocationModel;
  readonly services: readonly ServiceModel[];
  readonly activeBooking: QmsTicketDto | null;
  readonly selectedServiceId: string;
  readonly fullName: string;
  readonly phoneNumber: string;
  readonly dateOfBirth: string;
  readonly bookingDate: string;
  readonly bookingTime: string;
  readonly loadingService: boolean;
  readonly submitting: boolean;
  readonly cancellingBooking: boolean;
  readonly serviceError: UiError | null;
  readonly userInfoStatus: ZaloUserInfoStatus;
  readonly userInfoMessage: string | null;
  readonly bookingToastMessage: string | null;
  readonly onBack: () => void;
  readonly onSelectService: (serviceId: string) => void;
  readonly onFullNameChange: (value: string) => void;
  readonly onPhoneNumberChange: (value: string) => void;
  readonly onDateOfBirthChange: (value: string) => void;
  readonly onRequestUserInfo: () => void;
  readonly onBookingDateChange: (value: string) => void;
  readonly onBookingTimeChange: (value: string) => void;
  readonly onCancelActiveBooking: () => void;
  readonly onDismissBookingToast: () => void;
  readonly onSubmit: () => void;
  readonly onRetry: () => void;
}) {
  void [
    dateOfBirth,
    cancellingBooking,
    onDateOfBirthChange,
    onCancelActiveBooking,
  ];
  const today = new Date();
  const minBookingTime = getMinBookingTime(bookingDate);
  const bookingTimeValid = isStrictBookingTimeValid(bookingDate, bookingTime);
  const activeBookingServiceName =
  activeBooking === null
    ? ''
    : hasText(activeBooking.serviceName)
      ? activeBooking.serviceName
      : (
          services.find(
            (service) =>
              service.id ===
                activeBooking.serviceId ||
              service.backendId ===
                activeBooking.serviceId,
          )?.name ?? 'Chưa xác định'
        );
  const [timePickerMode, setTimePickerMode] = useState<TimePickerMode>('select');
  const [selectedHour = '06', selectedMinute = '00'] = bookingTime.split(':');
  const earliestMinutes = getEarliestBookingMinutes(bookingDate, today);
  const hourOptions = Array.from({ length: BOOKING_END_HOUR - BOOKING_START_HOUR + 1 }, (_, index) => String(BOOKING_START_HOUR + index).padStart(2, '0'));
  const minuteOptions = Array.from({ length: 60 / BOOKING_TIME_STEP_MINUTES }, (_, index) => String(index * BOOKING_TIME_STEP_MINUTES).padStart(2, '0'));
  const dateChoices = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() + index);
    return date;
  });

  const getAllowedMinutesForHour = (hourText: string): readonly string[] => {
    const hour = Number.parseInt(hourText, 10);
    return minuteOptions.filter((minuteText) => {
      const minute = Number.parseInt(minuteText, 10);
      const totalMinutes = (hour * 60) + minute;
      if (totalMinutes < BOOKING_START_MINUTES || totalMinutes > BOOKING_END_MINUTES) {
        return false;
      }
      if (earliestMinutes !== null && bookingDate === toLocalDateValue(today) && totalMinutes < earliestMinutes) {
        return false;
      }
      return true;
    });
  };

  const handleSelectHour = (nextHour: string): void => {
    const allowedMinutes = getAllowedMinutesForHour(nextHour);
    onBookingTimeChange(`${nextHour}:${allowedMinutes.includes(selectedMinute) ? selectedMinute : (allowedMinutes[0] ?? '00')}`);
  };

  const handleSelectMinute = (nextMinute: string): void => {
    onBookingTimeChange(`${selectedHour}:${nextMinute}`);
  };

  const handleNativeTimeKeyDown = (event: { readonly key: string; preventDefault: () => void }): void => {
    if (event.key === 'Enter') {
      event.preventDefault();
      onSubmit();
    }
  };

  return (
    <section className="flow-screen">
      <header className="screen-header">
        <button type="button" className="back-button" onClick={onBack} aria-label="Quay lại"><BackIcon /></button>
        <div className="screen-header-copy location-hero-copy">
          <h1>{location.name}</h1>
          <p className="location-hero-address">{location.address}</p>
        </div>
      </header>

      <section className="section-block">
        <SectionTitle title="Dịch vụ" />
        {loadingService ? <LoadingState label="Đang tải dịch vụ..." /> : null}
        {serviceError === null ? null : <section className="inline-error" role="alert"><p>{serviceError.message}</p><button type="button" onClick={onRetry}>Thử lại</button></section>}
        {!loadingService && serviceError === null && services.length === 0 ? <p className="empty-inline">Chưa có dịch vụ khả dụng.</p> : null}
        <div className="service-list">
          {services.map((service) => (
            <button key={service.id} type="button" className={`service-card ${selectedServiceId === service.id ? 'selected' : ''}`} onClick={() => onSelectService(selectedServiceId === service.id ? '' : service.id)} aria-pressed={selectedServiceId === service.id}>
              <span className="service-icon" aria-hidden="true">
                <img src="/icons/service.svg" alt="" aria-hidden="true" />
              </span>
              <span className="service-copy">
                <strong>{service.name}</strong>
                {service.description === null ? null : <span>{service.description}</span>}
              </span>
              <span className="service-state">{selectedServiceId === service.id ? 'Bỏ chọn' : 'Chọn'}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="section-block">
        <SectionTitle title="Thông tin người đăng ký" />
        <div className="prefill-field-row">
          <label htmlFor="full-name">
            Họ và tên
          </label>

          <button
            type="button"
            className={
              'secondary-button prefill-action-button'
            }
            onClick={onRequestUserInfo}
            disabled={
              userInfoStatus === 'loading'
            }
          >
            {userInfoStatus === 'loading'
              ? 'Đang lấy...'
              : 'Lấy họ tên từ Zalo'}
          </button>
        </div>

        <input
          id="full-name"
          value={fullName}
          onChange={(event) =>
            onFullNameChange(event.target.value)
          }
          placeholder="Nhập họ và tên"
        />

        {userInfoStatus === 'loading' ? (
          <p className="field-hint">
            Đang lấy tên từ Zalo...
          </p>
        ) : null}

        {userInfoMessage === null ? null : (
          <p
            className="field-hint"
            role="status"
          >
            {userInfoMessage}
          </p>
        )}

        <label htmlFor="phone-number">
          Số điện thoại
        </label>

        <input
          id="phone-number"
          type="tel"
          inputMode="tel"
          value={phoneNumber}
          onChange={(event) =>
            onPhoneNumberChange(event.target.value)
          }
          placeholder="Nhập số điện thoại"
          autoComplete="tel"
        />

        <p className="field-hint">Chức năng hẹn giờ sẽ được triển khai trong thời gian tới.</p>
        {bookingToastMessage === null ? null : <BookingToast message={bookingToastMessage} onClose={onDismissBookingToast} />}
        {BOOKING_SCHEDULE_ENABLED ? (
          <>
            <label>Ngày đặt số</label>
            <div className="date-strip" role="group" aria-label="Chọn ngày đặt số">
              {dateChoices.map((date) => {
                const value = toLocalDateValue(date);
                const label = new Intl.DateTimeFormat('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' }).format(date);
                return (
                  <button
                    key={value}
                    type="button"
                    className={`date-chip ${bookingDate === value ? 'selected' : ''}`}
                    data-date={value}
                    onClick={() => onBookingDateChange(value)}
                    aria-pressed={bookingDate === value}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <label htmlFor="booking-time">Giờ đặt số</label>
            {timePickerMode === 'select' ? (
              <div className="time-picker-card">
                <div className="time-picker-selects" role="group" aria-label="Chọn giờ đặt số">
                  <label className="time-picker-field" htmlFor="booking-hour">
                    <span>Giờ</span>
                    <select id="booking-hour" value={selectedHour} onChange={(event) => handleSelectHour(event.target.value)}>
                      {hourOptions.map((hour) => (
                        <option key={hour} value={hour} disabled={getAllowedMinutesForHour(hour).length === 0}>{hour}</option>
                      ))}
                    </select>
                  </label>
                  <span className="time-picker-separator" aria-hidden="true">:</span>
                  <label className="time-picker-field" htmlFor="booking-minute">
                    <span>Phút</span>
                    <select id="booking-minute" value={selectedMinute} onChange={(event) => handleSelectMinute(event.target.value)}>
                      {minuteOptions.map((minute) => (
                        <option key={minute} value={minute} disabled={!getAllowedMinutesForHour(selectedHour).includes(minute)}>{minute}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            ) : (
              <input id="booking-time" type="time" value={bookingTime} min={minBookingTime} max="20:55" step={300} onChange={(event) => onBookingTimeChange(event.target.value)} onKeyDown={handleNativeTimeKeyDown} />
            )}
            <button type="button" className="time-picker-toggle" onClick={() => setTimePickerMode((current) => (current === 'select' ? 'native' : 'select'))}>
              {timePickerMode === 'select' ? 'Đổi kiểu chọn giờ' : 'Đổi kiểu chọn giờ (về chọn nhanh)'}
            </button>
          </>
        ) : null}
      </section>

      {activeBooking === null ? null : (
        <section className="section-block warning-card" role="status">
          <strong>Bạn đã có số đang hoạt động tại đơn vị này. Vui lòng chờ cán bộ tại quầy gọi số.</strong>
          <dl className="compact-ticket-grid">
            <div>
              <dt>Số phiếu</dt>
              <dd>                
                {formatTicketNumber(
                  activeBooking.ticketNumber,
                )}
              </dd>
            </div>
            <div><dt>Dịch vụ</dt><dd>{activeBookingServiceName}</dd></div>
            {/* <div><dt>Trạng thái</dt><dd>{activeBooking.status}</dd></div> */}
          </dl>
          <p className="field-hint">Chức năng hủy số không được hỗ trợ.</p>
        </section>
      )}

      <button type="button" className="primary-button" onClick={onSubmit} disabled={submitting || activeBooking !== null || !hasText(fullName) || !hasText(selectedServiceId) || (BOOKING_SCHEDULE_ENABLED && (!hasText(bookingDate) || !bookingTimeValid))}>
        {submitting ? 'Đang đặt số...' : 'Xác nhận đặt số'}
      </button>
    </section>
  );
}

export function BookingDetailScreen({
  booking,
  cancelling,
  refreshingStatus,
  statusMessage,
  onCancel,
  onRefreshStatus,
  onDismissStatusMessage,
  onHome,
}: {
  readonly booking: QmsTicketDto;
  readonly cancelling: boolean;
  readonly refreshingStatus: boolean;
  readonly statusMessage: string | null;
  readonly onCancel: () => void;
  readonly onRefreshStatus: () => void;
  readonly onDismissStatusMessage: () => void;
  readonly onHome: () => void;
}) {
  void [refreshingStatus, onRefreshStatus];
  const [qrUrl, setQrUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!hasText(booking.qrPayload)) {
      setQrUrl(null);
      return undefined;
    }
    void QRCode.toDataURL(booking.qrPayload, { width: 192, margin: 1 }).then((url) => {
      if (active) {
        setQrUrl(url);
      }
    });
    return () => {
      active = false;
    };
  }, [booking.qrPayload]);

  return (
    <section className="flow-screen">
      <header className="screen-header">
        <button type="button" className="back-button" onClick={onHome} aria-label="Quay lại"><BackIcon /></button>
        <div>
          <p className="screen-title">Số đã đặt</p>
          <h1>Phiếu đăng ký</h1>
          <p>Thông tin chi tiết lượt đặt của bạn</p>
        </div>
      </header>
      <section className="status-pill confirmed">Đã xác nhận</section>
      {statusMessage === null ? null : <BookingToast message={statusMessage} onClose={onDismissStatusMessage} />}
      {hasText(booking.qrPayload) ? (
        <section className="qr-card">
          {qrUrl !== null ? <img src={qrUrl} alt="Mã QR của phiếu" /> : <span>Đang tạo QR...</span>}
        </section>
      ) : null}
      <section className="ticket-detail-card">
        <h2 className="ticket-number-hero">
          <span className="ticket-number-hero-label">
            Số phiếu
          </span>

          <strong className="ticket-number-hero-value">
            {hasText(booking.ticketNumber)
              ? formatTicketNumber(
                  booking.ticketNumber,
                )
              : booking.ticketId}
          </strong>
        </h2>

        <dl>
          <div><dt>Mã phiếu</dt><dd>{booking.ticketId}</dd></div>
          {hasText(booking.locationName) ? <div><dt>Đơn vị</dt><dd>{booking.locationName}</dd></div> : null}
          {hasText(booking.serviceName) ? <div><dt>Dịch vụ</dt><dd>{booking.serviceName}</dd></div> : null}
          {hasText(booking.counterName) ? <div><dt>Quầy</dt><dd>{booking.counterName}</dd></div> : null}
          {hasText(booking.fullName) ? <div><dt>Họ và tên</dt><dd>{booking.fullName}</dd></div> : null}
          {hasText(booking.submittedPhoneNumber) ? (
            <>
              <div>
                <dt>Số điện thoại</dt>
                <dd>{booking.submittedPhoneNumber}</dd>
              </div>

              <div className="ticket-session-note">
                <dt>Quyền riêng tư</dt>
                <dd>
                  Thông tin số điện thoại chỉ được lưu
                  trong phiên hiện tại.
                </dd>
              </div>
            </>
          ) : null}
          {hasText(booking.bookingDate) || hasText(booking.bookingTime) ? <div><dt>Ngày đăng ký</dt><dd>{formatBookingSlot(booking.bookingDate, booking.bookingTime)}</dd></div> : null}
          {hasText(booking.createdAt) ? (
            <div>
              <dt>Thời gian tạo</dt>
              <dd>
                {formatTicketDateTime(
                  booking.createdAt,
                )}
              </dd>
            </div>
          ) : null}
          {hasText(booking.updatedAt) ? (
            <div>
              <dt>Thời gian cập nhật</dt>
              <dd>
                {formatTicketDateTime(
                  booking.updatedAt,
                )}
              </dd>
            </div>
          ) : null}
          <div><dt>Trạng thái</dt><dd>{getTicketStatusLabel(booking.status)}</dd></div>
        </dl>
        
        {booking.canCancel ? (
          <button type="button" className="danger-button" disabled={cancelling} onClick={onCancel}>
            {cancelling ? 'Đang hủy...' : 'Hủy lượt'}
          </button>
        ) : null}
        <button type="button" className="secondary-button" onClick={onHome}>Về trang chủ</button>
      </section>
    </section>
  );
}

function HistoryScreen({
  currentBooking,
  history,
  loading,
  syncMessage,
  onBack,
  onViewCurrent,
}: {
  readonly currentBooking: QmsTicketDto | null;
  readonly history: readonly QmsTicketDto[];
  readonly loading: boolean;
  readonly syncMessage: string | null;
  readonly onBack: () => void;
  readonly onViewCurrent: () => void;
}) {
  return (
    <section className="flow-screen">
      <header className="screen-header">
        <button type="button" className="back-button" onClick={onBack} aria-label="Quay lại"><BackIcon /></button>
        <div>
          <p className="screen-title">Số đã đặt</p>
          <h1>Lịch sử đặt số</h1>
          <p>Phiếu đang hoạt động và các lượt trước đó</p>
        </div>
      </header>
      {syncMessage === null ? null : <SyncNote message={syncMessage} />}
      {loading ? <LoadingState label="Đang tải dữ liệu..." /> : null}
      {currentBooking === null ? (
        <section className="empty-card">
          <h2>Chưa có số đã đặt trong phiên này.</h2>
          <p>Backend chưa cung cấp API lịch sử/current booking. Ứng dụng chỉ hiển thị phiếu vừa tạo trong phiên này.</p>
        </section>
      ) : (
        <article className="history-ticket-card current">
          <strong>
            {formatTicketNumber(
              currentBooking.ticketNumber,
            )}
          </strong>
          <dl>
            <div><dt>Đơn vị</dt><dd>{currentBooking.locationName}</dd></div>
            <div><dt>Dịch vụ</dt><dd>{currentBooking.serviceName}</dd></div>
            {hasText(currentBooking.fullName) ? <div><dt>Người đăng ký</dt><dd>{currentBooking.fullName}</dd></div> : null}
            {hasText(currentBooking.counterName) ? <div><dt>Quầy</dt><dd>{currentBooking.counterName}</dd></div> : null}
            {hasText(currentBooking.createdAt) ? (
              <div>
                <dt>Thời gian tạo</dt>
                <dd>
                  {formatTicketDateTime(
                    currentBooking.createdAt,
                  )}
                </dd>
              </div>
            ) : null}
            <div><dt>Trạng thái</dt><dd>{getTicketStatusLabel(currentBooking.status)}</dd></div>
          </dl>
          <button type="button" className="secondary-button" onClick={onViewCurrent}>Xem chi tiết</button>
        </article>
      )}
      <section className="section-block">
        <SectionTitle title="Lịch sử đặt số" subtitle="Các phiếu trước" />
        {history.length === 0 ? <article className="empty-card"><p>Chức năng đang được cập nhật.</p></article> : history.map((ticket) => (
          <article key={ticket.ticketId} className="history-ticket-card">
            <strong>
              {formatTicketNumber(ticket.ticketNumber)}
            </strong>
            <dl>
              <div><dt>Đơn vị</dt><dd>{ticket.locationName}</dd></div>
              <div><dt>Lĩnh vực</dt><dd>{ticket.areaName}</dd></div>
              <div><dt>Dịch vụ</dt><dd>{ticket.serviceName}</dd></div>
              <div><dt>Ngày đặt</dt><dd>{formatBookingSlot(ticket.bookingDate, ticket.bookingTime)}</dd></div>
              {hasText(ticket.createdAt) ? (
                <div>
                  <dt>Thời gian tạo</dt>
                  <dd>
                    {formatTicketDateTime(
                      ticket.createdAt,
                    )}
                  </dd>
                </div>
              ) : null}
              <div><dt>Trạng thái</dt><dd>{ticket.status}</dd></div>
            </dl>
          </article>
        ))}
      </section>
    </section>
  );
}

function QueueScreen({ locations, location, queueStatus, serviceCounters, currentBooking, loading, syncMessage, onBack, onSelectLocation, onRefresh }: { readonly locations: readonly LocationModel[]; readonly location: LocationModel | null; readonly queueStatus: QmsQueueStatusDto | null; readonly serviceCounters: readonly QmsServiceCounterDto[]; readonly currentBooking: QmsTicketDto | null; readonly loading: boolean; readonly syncMessage: string | null; readonly onBack: () => void; readonly onSelectLocation: (location: LocationModel) => void; readonly onRefresh: () => void; }) {
  void [queueStatus, onRefresh];
  const [showLocationList, setShowLocationList] = useState(location === null);
  const canChangeLocation = location !== null && !showLocationList;
  const sessionTicket = currentBooking !== null && location !== null && currentBooking.locationId === location.backendId ? currentBooking : null;
  const ticketNumbers =
    sessionTicket === null
      ? []
      : getCounterTicketNumbers(sessionTicket);

  const waitingBeforeCount =
    sessionTicket === null
      ? 0
      : getWaitingBeforeCount(sessionTicket);

  const visibleCounters =
    sessionTicket === null
      ? []
      : serviceCounters.filter((counter) => {
          if (
            hasText(sessionTicket.counterObjectId) &&
            counter.counterObjectId ===
              sessionTicket.counterObjectId
          ) {
            return true;
          }

          return (
            hasText(sessionTicket.counterId) &&
            counter.counterId ===
              sessionTicket.counterId
          );
        });
  useEffect(() => {
    setShowLocationList(location === null);
  }, [location]);

  const handleSelectLocation = (nextLocation: LocationModel): void => {
    setShowLocationList(false);
    onSelectLocation(nextLocation);
  };

  return (
    <section className="flow-screen">
      <header className="screen-header">
        <button type="button" className="back-button" onClick={onBack} aria-label="Quay lại"><BackIcon /></button>
        <div role={canChangeLocation ? 'button' : undefined} tabIndex={canChangeLocation ? 0 : undefined} className={`screen-header-copy screen-header-action-copy ${canChangeLocation ? 'interactive' : ''}`} onClick={canChangeLocation ? () => setShowLocationList(true) : undefined} onKeyDown={canChangeLocation ? (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setShowLocationList(true); } } : undefined} aria-label={canChangeLocation ? 'Chọn lại đơn vị' : undefined}>
          <p className="screen-title">Tình hình số thứ tự</p>
          <h1>{location?.name ?? 'Chọn đơn vị'}</h1>
          <p>{location?.address ?? 'Chọn đơn vị để xem tình hình'}</p>
        </div>
        {canChangeLocation ? <button type="button" className="header-icon-button" onClick={() => setShowLocationList(true)} aria-label="Chọn lại đơn vị" title="Chọn lại đơn vị">↺</button> : null}
      </header>
      {syncMessage === null ? null : <SyncNote message={syncMessage} />}
      {location === null || showLocationList ? (
        <section className="section-block queue-location-section">
          <p className="section-kicker">Chọn đơn vị</p>
          <div className="location-list queue-location-list">
            {locations.map((item) => (
              <button key={item.id} type="button" className="location-card" onClick={() => handleSelectLocation(item)}>
                <span className="location-copy">
                  <strong>{item.name}</strong>
                  <span>{item.address}</span>
                </span>
                <span className="location-arrow" aria-hidden="true">›</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}
      {loading ? <LoadingState label="Đang tải tình hình..." /> : null}
      {!loading && location !== null && sessionTicket !== null ? (
        <section className="section-block">
          <SectionTitle title="Phiếu của bạn" />

          <article className="counter-card">
            <div
  className={`queue-user-ticket-panel status-${sessionTicket.status.toLowerCase()}`}
>
              <span>Phiếu của bạn</span>

              <strong>
                {hasText(sessionTicket.ticketNumber)
                ? `Số ${formatTicketNumber(
                    sessionTicket.ticketNumber,
                  )}`
                : sessionTicket.ticketId}
              </strong>

              <em>
                {getTicketStatusLabel(
                  sessionTicket.status,
                )}
              </em>

              {hasText(sessionTicket.counterName) ||
              hasText(sessionTicket.serviceName) ? (
                <div className="queue-user-ticket-routing">
                  {hasText(
                    sessionTicket.counterName,
                  ) ? (
                    <span className="queue-user-ticket-counter">
                      {sessionTicket.counterName}
                    </span>
                  ) : null}

                  {hasText(
                    sessionTicket.serviceName,
                  ) ? (
                    <span className="queue-user-ticket-service">
                      {sessionTicket.serviceName}
                    </span>
                  ) : null}
                </div>
              ) : null}

              {sessionTicket.status === 'WAITING' ? (
                <small className="queue-user-ticket-waiting-note">
                {waitingBeforeCount === 0
                  ? 'Không còn số nào trước bạn'
                  : `Còn ${waitingBeforeCount} số trước bạn`}
              </small>
              ) : null}

              {sessionTicket.status === 'CALLING' ? (
                <small>
                  {hasText(sessionTicket.counterName)
                    ? `Mời bạn đến ${sessionTicket.counterName}`
                    : 'Đã đến lượt của bạn'}
                </small>
              ) : null}
            </div>
          </article>
        </section>
      ) : null}

      {!loading && location !== null ? (
        <section className="section-block">
          <SectionTitle title="Danh sách số thứ tự" />

          {sessionTicket === null ? (
            <article className="empty-card">
              <p>
                Hãy đặt số để xem tình hình tại quầy
                của bạn.
              </p>
            </article>
          ) : null}

          {sessionTicket !== null &&
          ticketNumbers.length === 0 ? (
            <article className="empty-card">
              <p>
                Chưa có dữ liệu số thứ tự tại quầy
                của bạn.
              </p>
            </article>
          ) : null}

          {sessionTicket !== null &&
          ticketNumbers.length > 0 &&
          visibleCounters.length === 0 ? (
            <article className="counter-card">
              <div className="counter-card-header">
                <div>
                  <strong>
                    {hasText(sessionTicket.counterName)
                      ? sessionTicket.counterName
                      : 'Quầy chưa xác định'}
                  </strong>

                  {hasText(sessionTicket.serviceName) ? (
                    <span>
                      {sessionTicket.serviceName}
                    </span>
                  ) : null}
                </div>
              </div>

              <div
                className="queue-ticket-number-list"
                aria-label="Các số thứ tự tại quầy"
              >
                {ticketNumbers.map((ticket) => (
                  <span
                    key={ticket.ticketId}
                    className={
                      ticket.isCurrentUser
                        ? 'queue-ticket-number is-current-user'
                        : 'queue-ticket-number'
                    }
                  >
                    <strong>
                      {formatTicketNumber(
                        ticket.ticketNumber,
                      )}
                    </strong>

                    {ticket.isCurrentUser ? (
                      <small>
                        Phiếu của bạn
                      </small>
                    ) : null}
                  </span>
                ))}
              </div>
            </article>
          ) : null}

          <div className="counter-list">
            {visibleCounters.map((counter) => (
              <article
                key={
                  counter.counterObjectId ??
                  counter.serviceCounterId
                }
                className="counter-card"
              >
                <div className="counter-card-header">
                  <div>
                    <strong>
                      {counter.counterName}
                    </strong>

                    {hasText(counter.serviceName) ? (
                      <span>
                        {counter.serviceName}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div
                  className="queue-ticket-number-list"
                  aria-label={`Các số thứ tự tại ${counter.counterName}`}
                >
                  {ticketNumbers.map((ticket) => (
                    <span
                      key={ticket.ticketId}
                      className={
                        ticket.isCurrentUser
                          ? 'queue-ticket-number is-current-user'
                          : 'queue-ticket-number'
                      }
                    >
                      <strong>
                        {formatTicketNumber(
                          ticket.ticketNumber,
                        )}
                      </strong>

                      {ticket.isCurrentUser ? (
                        <small>
                          Phiếu của bạn
                        </small>
                      ) : null}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </section>
  );
}

function CurrentBookingEmptyScreen({ onBack }: { readonly onBack: () => void }) {
  return (
    <section className="flow-screen">
      <header className="screen-header">
        <button type="button" className="back-button" onClick={onBack} aria-label="Quay lại"><BackIcon /></button>
        <div>
          <p className="screen-title">Số đã đặt</p>
          <h1>Chưa có số đã đặt trong phiên này.</h1>
          <p>Bạn hãy quay lại trang Đặt số trực tuyến để chọn dịch vụ.</p>
        </div>
      </header>
      <article className="empty-card">
        <p>Sau khi đặt số thành công, phiếu sẽ xuất hiện tại đây.</p>
      </article>
    </section>
  );
}

function ProcedureQrImage({ procedure }: { readonly procedure: QmsProcedureDto }) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const safeUrl = isSafeExternalUrl(procedure.qrContent) ? procedure.qrContent : null;

  useEffect(() => {
    if (!hasText(procedure.qrContent)) {
      setQrUrl(null);
      return;
    }
    let active = true;
    void QRCode.toDataURL(procedure.qrContent, { width: 168, margin: 1 }).then((url) => {
      if (active) {
        setQrUrl(url);
      }
    });
    return () => {
      active = false;
    };
  }, [procedure.qrContent]);

  if (!hasText(procedure.qrContent)) {
    return <p className="procedure-qr-empty">Chưa có mã QR.</p>;
  }

  const openProcedureLink = async (): Promise<void> => {
    if (safeUrl === null) {
      return;
    }
    const opened = await openExternalUrl(safeUrl);
    if (!opened) {
      setOpenError('Không mở được liên kết. Vui lòng thử lại.');
    }
  };

  const qrContent = qrUrl === null
    ? <span>Đang tạo mã QR...</span>
    : <img src={qrUrl} alt={`Mã QR thủ tục ${procedure.procedureName}`} />;

  return (
    <div className="procedure-qr-block">
      {safeUrl === null ? (
        qrContent
      ) : (
        <button type="button" className="procedure-qr-button" onClick={openProcedureLink} aria-label={`Mở thủ tục ${procedure.procedureName}`}>
          {qrContent}
        </button>
      )}
      <p>{procedure.qrContent}</p>
      {safeUrl === null ? null : (
        <button type="button" className="secondary-button procedure-open-link-button" onClick={openProcedureLink}>
          Mở liên kết thủ tục
        </button>
      )}
      {openError === null ? null : <BookingToast message={openError} onClose={() => setOpenError(null)} />}
    </div>
  );
}

function DocumentsScreen({
  locations,
  location,
  documents,
  procedures,
  loading,
  onBack,
  onSelectLocation,
  onShowLocationList,
  onOpenDocument,
}: {
  readonly locations: readonly LocationModel[];
  readonly location: LocationModel | null;
  readonly documents: readonly LocationDocumentModel[];
  readonly procedures: readonly QmsProcedureDto[];
  readonly loading: boolean;
  readonly onBack: () => void;
  readonly onSelectLocation: (location: LocationModel) => void;
  readonly onShowLocationList: () => void;
  readonly onOpenDocument: (document: LocationDocumentModel) => void;
}) {
  const canChangeLocation = location !== null;
  const [activeTab, setActiveTab] = useState<DocumentsTab>('documents');
  return (
    <section className="flow-screen">
      <header className="screen-header">
        <button type="button" className="back-button" onClick={onBack} aria-label="Quay lại"><BackIcon /></button>
        <div role={canChangeLocation ? 'button' : undefined} tabIndex={canChangeLocation ? 0 : undefined} className={`screen-header-copy screen-header-action-copy ${canChangeLocation ? 'interactive' : ''}`} onClick={canChangeLocation ? onShowLocationList : undefined} onKeyDown={canChangeLocation ? (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onShowLocationList(); } } : undefined} aria-label={canChangeLocation ? 'Chọn lại đơn vị' : undefined}>
          <p className="screen-title">Tài liệu đơn vị</p>
          <h1>{location?.name ?? 'Chọn đơn vị'}</h1>
          <p>{location?.address ?? 'Chọn đơn vị để xem tài liệu hướng dẫn'}</p>
        </div>
        {canChangeLocation ? <button type="button" className="header-icon-button" onClick={onShowLocationList} aria-label="Chọn lại đơn vị" title="Chọn lại đơn vị">↺</button> : null}
      </header>
      {location === null ? (
        <LocationPicker locations={locations} onSelect={onSelectLocation} />
      ) : null}
      {loading ? <LoadingState label="Đang tải tài liệu..." /> : null}
      {location !== null ? (
        <div className="documents-tab-list" role="tablist" aria-label="Nhóm thông tin đơn vị">
          <button type="button" role="tab" aria-selected={activeTab === 'documents'} className={activeTab === 'documents' ? 'selected' : ''} onClick={() => setActiveTab('documents')}>Tài liệu</button>
          <button type="button" role="tab" aria-selected={activeTab === 'procedures'} className={activeTab === 'procedures' ? 'selected' : ''} onClick={() => setActiveTab('procedures')}>Thủ tục</button>
        </div>
      ) : null}
      {location !== null && !loading && activeTab === 'documents' && documents.length === 0 ? (
        <article className="empty-card">
          <h2>Chưa có tài liệu</h2>
          <p>Đơn vị này chưa có tài liệu hướng dẫn để hiển thị.</p>
        </article>
      ) : null}
      {location !== null && !loading && activeTab === 'procedures' && procedures.length === 0 ? (
        <article className="empty-card">
          <h2>Chưa có thủ tục</h2>
          <p>Đơn vị này chưa có thủ tục để hiển thị.</p>
        </article>
      ) : null}
      {location !== null && activeTab === 'documents' && documents.length > 0 ? (
        <section className="section-block">
          <SectionTitle title="Tài liệu đang có" subtitle="Hồ sơ và biểu mẫu" />
          <div className="document-list">
            {documents.map((document) => (
              <article key={document.id} className="document-card">
                <div className="document-card-copy">
                  <strong>{document.title}</strong>
                  {document.description === null ? null : <p>{document.description}</p>}
                  {/* {hasText(document.updatedAt) ? <span>Cập nhật: {formatDateTime(document.updatedAt)}</span> : null} */}
                  {document.documentType === 'TEXT' && document.content !== null ? (
                    <div className="document-text">{document.content}</div>
                  ) : null}
                  {hasText(document.mediaContent) && document.url === null ? <p className="field-hint">Nội dung media chưa thể tải qua máy chủ trung gian.</p> : null}
                  {document.url !== null &&
                  isImageMediaUrl(document.url) ? (
                    <img
                      className="document-image"
                      src={document.url}
                      alt={document.title}
                      loading="lazy"
                    />
                  ) : null}

                  {document.url !== null &&
                  isVideoMediaUrl(document.url) ? (
                    <div className="document-video-frame">
                      <video
                        className="document-video"
                        src={document.url}
                        controls
                        playsInline
                        preload="metadata"
                      >
                        Trình duyệt không hỗ trợ phát video.
                      </video>
                    </div>
                  ) : null}
                  
                </div>
                {document.documentType === 'TEXT' || document.url === null || isImageMediaUrl(document.url) || isVideoMediaUrl(document.url) ? null : (
                  <button type="button" className="secondary-button document-open-button" onClick={() => onOpenDocument(document)}>
                    Mở tài liệu
                  </button>
                )}
              </article>
            ))}
          </div>
        </section>
      ) : null}
      {location !== null && activeTab === 'procedures' && procedures.length > 0 ? (
        <section className="section-block">
          <SectionTitle title="Thủ tục đang có" subtitle="Hướng dẫn thực hiện" />
          <div className="procedure-list">
            {procedures.map((procedure) => (
              <article key={procedure.procedureId} className="procedure-card">
                <div className="procedure-card-header">
                  <img src="/icons/procedure.svg" alt="" aria-hidden="true" />
                  <div>
                    <strong>{procedure.procedureName}</strong>
                    <span>{procedure.status === 'ACTIVE' ? 'Đang áp dụng' : 'Tạm ngưng'}</span>
                  </div>
                </div>
                {procedure.description === null ? null : <p>{procedure.description}</p>}
                {/* {hasText(procedure.updatedAt) ? <span className="procedure-updated-at">Cập nhật: {formatDateTime(procedure.updatedAt)}</span> : null} */}
                <ProcedureQrImage procedure={procedure} />
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </section>
  );
}

void [useAutoRefresh, BookingSuggestionModal, BookingScreen, HistoryScreen, QueueScreen];

export function App({ dataSources, initializeRuntime }: AppProps = {}) {
  const resolvedDataSources = useMemo(() => dataSources ?? createAppDataSources(), [dataSources]);
  const { masterData, queue } = resolvedDataSources;
  const [runtimeState, setRuntimeState] = useState<ZaloRuntimeState>({ phase: 'initializing' });
  const [screen, setScreen] = useState<Screen>('home');
  const [loading, setLoading] = useState<LoadingTarget>('bootstrap');
  const [error, setError] = useState<UiError | null>(null);
  const [locations, setLocations] = useState<readonly LocationModel[]>([]);
  const [areas, setAreas] = useState<readonly AreaModel[]>([]);
  const [services, setServices] = useState<readonly ServiceModel[]>([]);
const [currentBooking, setCurrentBooking] =
  useState<QmsTicketDto | null>(
    loadPersistedCurrentBooking,
  );
  const [locationActiveBooking, setLocationActiveBooking] = useState<QmsTicketDto | null>(null);
  const [bookingHistory, setBookingHistory] = useState<readonly QmsTicketDto[]>([]);
  const [queueStatus, setQueueStatus] = useState<QmsQueueStatusDto | null>(null);
  const [serviceCounters, setServiceCounters] = useState<readonly QmsServiceCounterDto[]>([]);
  const [locationDocuments, setLocationDocuments] = useState<readonly LocationDocumentModel[]>([]);
  const [locationProcedures, setLocationProcedures] = useState<readonly QmsProcedureDto[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<LocationModel | null>(null);
  const [, setSelectedAreaId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [zaloUserId, setZaloUserId] =  useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [zaloUserInfoStatus, setZaloUserInfoStatus] = useState<ZaloUserInfoStatus>('idle');
  const [zaloUserInfoMessage, setZaloUserInfoMessage] = useState<string | null>(null);
  const [bookingDate, setBookingDate] = useState(() => getNextBookingSlot().bookingDate);
  const [bookingTime, setBookingTime] = useState(() => getNextBookingSlot().bookingTime);
  const [bookingToastMessage, setBookingToastMessage] = useState<string | null>(null);
  const [bookingSuggestion, setBookingSuggestion] = useState<BookingSuggestionState | null>(null);
  const [externalLinkErrorMessage, setExternalLinkErrorMessage] = useState<string | null>(null);
  const [activeNotification, setActiveNotification] = useState<QmsNotificationDto | null>(null);
  const [pendingNotifications, setPendingNotifications] = useState<readonly QmsNotificationDto[]>([]);
  const [toastQueue, setToastQueue] = useState<readonly AppToast[]>([]);
  const bookingInFlight = useRef(false);
  const bookingStatusInFlight = useRef(false);
  const requestController = useRef<AbortController | null>(null);
  const historyController = useRef<AbortController | null>(null);
  const queueController = useRef<AbortController | null>(null);
  const documentsController = useRef<AbortController | null>(null);
  const notificationsController = useRef<AbortController | null>(null);
  const seenNotificationIds = useRef<Set<string>>(loadSeenNotificationIds());
  const queuedNotificationIds = useRef<Set<string>>(new Set());
  const ticketAlertIds =
  useRef<Set<string>>(
    loadTicketAlertIds(),
  );
  const [historySyncMessage, setHistorySyncMessage] = useState<string | null>(null);
  const [queueSyncMessage, setQueueSyncMessage] = useState<string | null>(null);
  const effectiveLocationActiveBooking =
  useMemo(() => {
    if (
      isBookingForLocation(
        locationActiveBooking,
        selectedLocation,
      )
    ) {
      return locationActiveBooking;
    }

    if (
      isBookingForLocation(
        currentBooking,
        selectedLocation,
      )
    ) {
      return currentBooking;
    }

    return null;
  }, [
    currentBooking,
    locationActiveBooking,
    selectedLocation,
  ]);
  const navigate = useCallback((nextScreen: Screen) => {
    window.history.pushState({ qmsScreen: nextScreen }, '', window.location.href);
    setScreen(nextScreen);
  }, []);

  const loadLocations = useCallback(async () => {
    setLoading('locations');
    setError(null);
    try {
      const result = await masterData.getLocations(requestController.current?.signal);
      setLocations(result.map(mapLocation));
      return result;
    } catch (caught) {
      setError(mapApiError(caught, 'locations'));
      return [];
    } finally {
      setLoading(null);
    }
  }, [masterData]);

  const loadActiveBookingForLocation = useCallback(async (locationId: string, signal?: AbortSignal) => {
    if (!hasText(locationId)) {
      setLocationActiveBooking(null);
      return null;
    }
    try {
      const activeBooking = await queue.getCurrentBooking(locationId, signal);
      setLocationActiveBooking(activeBooking);
      if (activeBooking !== null) {
        setCurrentBooking(activeBooking);
      }
      return activeBooking;
    } catch (caught) {
      setLocationActiveBooking(null);
      if (caught instanceof QmsApiError && caught.serverCode === 'BACKEND_NOT_SUPPORTED') {
        return null;
      }
      throw caught;
    }
  }, [queue]);

  const loadAreas = useCallback(async (location: LocationModel) => {
    setLoading('services');
    setError(null);
    const nextSlot = getNextBookingSlot();
    setSelectedLocation(location);
    setSelectedAreaId('');
    setSelectedServiceId('');
    setBookingDate(nextSlot.bookingDate);
    setBookingTime(nextSlot.bookingTime);
    setBookingToastMessage(null);
    setLocationActiveBooking(null);
    setAreas([]);
    setServices([]);
    try {
      const [loadedServices] = await Promise.all([
        masterData.getServices(location.backendId, requestController.current?.signal),
        loadActiveBookingForLocation(location.id, requestController.current?.signal),
      ]);
      if (import.meta.env.DEV) {
        console.debug('[QMS] services loaded', { locationId: location.id, organizationId: location.backendId, count: loadedServices.length });
      }
      setServices(loadedServices.map(mapService));
      return [] as readonly QmsAreaDto[];
    } catch (caught) {
      setError(mapApiError(caught, 'services'));
      return [] as readonly QmsAreaDto[];
    } finally {
      setLoading(null);
    }
  }, [loadActiveBookingForLocation, masterData]);

  const loadServices = useCallback(async () => {
    setSelectedAreaId('');
    setSelectedServiceId('');
    setServices([]);
    if (selectedLocation === null) {
      return;
    }
    setLoading('services');
    setError(null);
    try {
      const loadedServices = await masterData.getServices(selectedLocation.backendId, requestController.current?.signal);
      if (import.meta.env.DEV) {
        console.debug('[QMS] services loaded', { locationId: selectedLocation.id, organizationId: selectedLocation.backendId, count: loadedServices.length });
      }
      setServices(loadedServices.map(mapService));
    } catch (caught) {
      setError(mapApiError(caught, 'services'));
    } finally {
      setLoading(null);
    }
  }, [masterData, selectedLocation]);

  useEffect(() => {
    if (screen !== 'booking' || selectedLocation === null) {
      return;
    }
    let active = true;
    setZaloUserInfoStatus('loading');
    setZaloUserInfoMessage(null);
    void getZaloUserPrefill()
      .then((prefill) => {
        if (!active) {
          return;
        }

        setZaloUserInfoStatus('success');

        if (hasText(prefill.userId)) {
          setZaloUserId(prefill.userId);
        }

        if (hasText(prefill.displayName)) {
          setFullName((current) =>
            hasText(current)
              ? current
              : prefill.displayName,
          );
        } else {
          setZaloUserInfoMessage(
            'Chưa nhận được tên từ Zalo. Vui lòng nhập thủ công.',
          );
        }
      })
      .catch((caught) => {
        if (!active) {
          return;
        }
        const message = caught instanceof Error ? caught.message.toLowerCase() : '';
        if (message.includes('permission') || message.includes('deny') || message.includes('denied') || message.includes('-1401')) {
          setZaloUserInfoStatus('permission-denied');
        } else if (message.includes('not found') || message.includes('unsupported')) {
          setZaloUserInfoStatus('unsupported');
        } else {
          setZaloUserInfoStatus('error');
        }
      });
    return () => {
      active = false;
    };
  }, [screen, selectedLocation]);

  const handleFullNameChange = useCallback((value: string) => {
    setFullName(value);
    setZaloUserInfoMessage(null);
  }, []);
  const handlePhoneNumberChange =
    useCallback((value: string) => {
      setPhoneNumber(
        value.replace(/[^\d+\s().-]/g, ''),
      );
    }, []);
  const handleDateOfBirthChange = useCallback((value: string) => {
    setDateOfBirth(value);
    setZaloUserInfoMessage(null);
  }, []);

  const handleRequestUserInfo =
  useCallback(() => {
    setZaloUserInfoStatus('loading');
    setZaloUserInfoMessage(null);

    void getZaloUserPrefill(true)
      .then((prefill) => {
        setZaloUserInfoStatus('success');

        if (hasText(prefill.userId)) {
          setZaloUserId(prefill.userId);
        }

        if (hasText(prefill.displayName)) {
          setFullName((current) =>
            hasText(current)
              ? current
              : prefill.displayName,
          );
        } else {
          setZaloUserInfoMessage(
            'Chưa nhận được tên từ Zalo. Vui lòng nhập thủ công.',
          );
        }
      })
      .catch((caught) => {
        const message =
          caught instanceof Error
            ? caught.message.toLowerCase()
            : '';

        if (
          message.includes('permission') ||
          message.includes('deny') ||
          message.includes('denied') ||
          message.includes('-1401')
        ) {
          setZaloUserInfoStatus(
            'permission-denied',
          );
        } else if (
          message.includes('not found') ||
          message.includes('unsupported')
        ) {
          setZaloUserInfoStatus('unsupported');
        } else {
          setZaloUserInfoStatus('error');
        }

        setZaloUserInfoMessage(
          'Chưa thể lấy thông tin từ Zalo. Vui lòng nhập thủ công.',
        );
      });
  }, []);

  
  const loadQueue = useCallback(async (locationId: string, mode: RefreshMode = 'initial') => {
    if (!hasText(locationId)) {
      return;
    }
    clearAbortController(queueController);
    const controller = new AbortController();
    queueController.current = controller;
    const matchedLocation = locations.find((item) => item.id === locationId || item.backendId === locationId) ?? null;
    setSelectedLocation(matchedLocation);
    if (mode === 'initial') {
      setLoading('queue');
      setError(null);
      setQueueSyncMessage(null);
    }
    setServiceCounters([]);
    setQueueStatus(null);
    try {
      const counters = await masterData.getServiceCounters(matchedLocation?.backendId ?? locationId, controller.signal);
      setServiceCounters(counters);
    } catch (caught) {
      setServiceCounters([]);
      if (mode === 'initial') {
        setError(mapApiError(caught, 'queue'));
      } else {
        setQueueSyncMessage('Không tải được dữ liệu quầy. Ứng dụng sẽ thử lại sau.');
      }
    } finally {
      if (queueController.current === controller) {
        queueController.current = null;
      }
      setLoading((current) => (current === 'queue' ? null : current));
    }
  }, [locations, masterData]);

  const loadHistory = useCallback(async (locationId: string, mode: RefreshMode = 'initial') => {
    if (!hasText(locationId)) {
      return;
    }
    const matchedLocation = locations.find((item) => item.id === locationId) ?? null;
    setSelectedLocation(matchedLocation);
    if (mode === 'initial') {
      setError(null);
      setHistorySyncMessage('Backend chưa cung cấp API lịch sử/current booking. Ứng dụng chỉ hiển thị phiếu vừa tạo trong phiên này.');
    }
    setLoading((current) => (current === 'history' ? null : current));
  }, [locations]);

  const loadDocuments = useCallback(async (locationId: string) => {
    if (!hasText(locationId)) {
      return;
    }
    clearAbortController(documentsController);
    const controller = new AbortController();
    documentsController.current = controller;
    const matchedLocation = locations.find((item) => item.id === locationId || item.backendId === locationId) ?? null;
    setSelectedLocation(matchedLocation);
    setError(null);
    setLocationDocuments([]);
    setLocationProcedures([]);
    setLoading('documents');
    try {
      const organizationId = matchedLocation?.backendId ?? locationId;
      const [documents, procedures] = await Promise.all([
        masterData.getLocationDocuments(organizationId, controller.signal),
        masterData.getLocationProcedures(organizationId, controller.signal),
      ]);
      setLocationDocuments(documents.map(mapLocationDocument));
      setLocationProcedures(procedures);
    } catch (caught) {
      setError(mapApiError(caught, 'documents'));
    } finally {
      if (documentsController.current === controller) {
        documentsController.current = null;
      }
      setLoading((current) => (current === 'documents' ? null : current));
    }
  }, [locations, masterData]);

  const loadNotifications = useCallback(async () => {
    return Promise.resolve();
  }, []);

  useEffect(() => {
    requestController.current = new AbortController();
    return () => {
      requestController.current?.abort();
      clearAbortController(historyController);
      clearAbortController(queueController);
      clearAbortController(documentsController);
      clearAbortController(notificationsController);
      requestController.current = null;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void (initializeRuntime ?? (() => initializeZaloRuntime(getRuntimeConfig())))()
      .then((state) => {
        if (active) {
          setRuntimeState(state);
        }
      })
      .catch(() => {
        if (active) {
          setRuntimeState({ phase: 'unsupported' });
        }
      });
    return () => {
      active = false;
    };
  }, [initializeRuntime]);

  useEffect(() => {
    const loadTimer = window.setTimeout(() => {
      void loadLocations();
    }, 0);
    window.history.replaceState({ qmsScreen: 'home' }, '', window.location.href);
    const onPopState = (event: PopStateEvent): void => {
      const historyState = event.state as { readonly qmsScreen?: unknown } | null;
      const nextScreen = historyState?.qmsScreen;
      setScreen(
        nextScreen === 'home' ||
          nextScreen === 'locations' ||
          nextScreen === 'booking' ||
        nextScreen === 'current-booking' ||
        nextScreen === 'history' ||
        nextScreen === 'queue' ||
        nextScreen === 'documents-locations' ||
        nextScreen === 'documents'
          ? nextScreen
          : 'home',
      );
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.clearTimeout(loadTimer);
      window.removeEventListener('popstate', onPopState);
    };
  }, [loadLocations]);

  useEffect(() => {
    if (screen !== 'history') {
      clearAbortController(historyController);
      setHistorySyncMessage(null);
    }
    if (screen !== 'queue') {
      clearAbortController(queueController);
      setQueueSyncMessage(null);
    }
    if (screen !== 'booking') {
      setBookingToastMessage(null);
      setBookingSuggestion(null);
    }
    if (screen !== 'documents' && screen !== 'documents-locations') {
      clearAbortController(documentsController);
    }
  }, [screen]);

  useEffect(() => {
    if (bookingToastMessage === null) {
      return;
    }
    const timeoutId = window.setTimeout(() => {
      setBookingToastMessage(null);
    }, TOAST_AUTO_DISMISS_MS);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [bookingToastMessage]);

  useEffect(() => {
    if (activeNotification !== null || pendingNotifications.length === 0) {
      return;
    }
    const [nextNotification, ...remaining] = pendingNotifications;
    if (nextNotification !== undefined && !isModalNotification(nextNotification)) {
      setToastQueue((current) => [...current, toToastModel(nextNotification)].slice(-3));
      setPendingNotifications(remaining);
      return;
    }
    setActiveNotification(nextNotification ?? null);
    setPendingNotifications(remaining);
  }, [activeNotification, pendingNotifications]);
  useEffect(() => {
    persistCurrentBooking(currentBooking);
  }, [currentBooking]);
  useEffect(() => {
    const clearExpiredBooking = () => {
      setCurrentBooking((booking) => {
        if (
          booking !== null &&
          isBookingFromPreviousDay(booking)
        ) {
          window.localStorage.removeItem(
            CURRENT_BOOKING_STORAGE_KEY,
          );
          return null;
        }

        return booking;
      });

      setLocationActiveBooking((booking) => {
        if (
          booking !== null &&
          isBookingFromPreviousDay(booking)
        ) {
          return null;
        }

        return booking;
      });
    };

    clearExpiredBooking();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        clearExpiredBooking();
      }
    };

    document.addEventListener(
      'visibilitychange',
      onVisibilityChange,
    );

    // Trường hợp app được để mở liên tục qua 00:00.
    const intervalId = window.setInterval(
      clearExpiredBooking,
      60_000,
    );

    return () => {
      document.removeEventListener(
        'visibilitychange',
        onVisibilityChange,
      );
      window.clearInterval(intervalId);
    };
  }, []);
  const createBooking = useCallback(async () => {
  if (BOOKING_SCHEDULE_ENABLED) {
    const validationMessage =
      getStrictBookingTimeValidationMessage(
        bookingDate,
        bookingTime,
      );

    if (validationMessage !== null) {
      const suggestion =
        buildBookingSuggestionState(
          bookingDate,
          bookingTime,
        );

      setBookingSuggestion(suggestion);

      if (suggestion === null) {
        setBookingToastMessage(
          validationMessage,
        );
      }

      return;
    }
  }

  if (
      bookingInFlight.current ||
      selectedLocation === null ||
      effectiveLocationActiveBooking !== null ||
      !hasText(selectedServiceId) ||
      !hasText(fullName) ||
      (
        BOOKING_SCHEDULE_ENABLED &&
        (
          !hasText(bookingDate) ||
          !hasText(bookingTime)
        )
      )
    ) {
      return;
    }

    bookingInFlight.current = true;
    setLoading('booking');
    setError(null);
    setBookingToastMessage(null);
    setBookingSuggestion(null);
    try {
      const selectedService = services.find((service) => service.id === selectedServiceId);
      const booking = await queue.createBooking(
        {
          locationId:
            selectedLocation.backendId,

          serviceId:
            selectedService?.backendId ??
            selectedServiceId,

          customerName: fullName.trim(),

          userId: zaloUserId,
        },
        requestController.current?.signal,
      );
      const submittedPhoneNumber =
      phoneNumber.trim();

      const sessionBooking: QmsTicketDto = {
        ...booking,

        /*
        * Backend có thể chỉ trả ID và số phiếu.
        * Giữ thông tin người dùng vừa chọn để hiển thị
        * trên phiếu, cảnh báo và localStorage.
        */
        locationId: hasText(booking.locationId)
          ? booking.locationId
          : selectedLocation.backendId,

        locationName: hasText(
          booking.locationName,
        )
          ? booking.locationName
          : selectedLocation.name,

        serviceId: hasText(booking.serviceId)
          ? booking.serviceId
          : (
              selectedService?.backendId ??
              selectedServiceId
            ),

        serviceName: hasText(
          booking.serviceName,
        )
          ? booking.serviceName
          : (selectedService?.name ?? ''),

        fullName: hasText(booking.fullName)
          ? booking.fullName
          : fullName.trim(),

        ...(hasText(submittedPhoneNumber)
          ? {
              submittedPhoneNumber,
            }
          : {}),
      };
      setCurrentBooking(sessionBooking);
      setLocationActiveBooking(sessionBooking);
      setBookingHistory((current) => [sessionBooking, ...current.filter((item) => item.ticketId !== sessionBooking.ticketId)]);
      setToastQueue((current) => [
        ...current,
        {
          toastId: `booking-success-${sessionBooking.ticketId}`,
          title: 'Đặt số thành công',
          message: hasText(
            sessionBooking.ticketNumber,
          )
            ? hasText(sessionBooking.serviceName)
              ? `Bạn đã đặt số ${formatTicketNumber(
                sessionBooking.ticketNumber,
              )} cho dịch vụ ${
                sessionBooking.serviceName
              } thành công.`
              : `Bạn đã đặt số ${formatTicketNumber(
                sessionBooking.ticketNumber,
              )} thành công.`
            : hasText(sessionBooking.serviceName)
              ? `Bạn đã đặt số cho dịch vụ ${sessionBooking.serviceName} thành công.`
              : 'Phiếu đặt số đã được tạo thành công.',
        },
      ].slice(-3));
      navigate('current-booking');
    } catch (caught) {
      setBookingToastMessage(mapApiError(caught, 'booking').message);
    } finally {
      bookingInFlight.current = false;
      setLoading(null);
    }
  }, [
    bookingDate,
    bookingTime,
    effectiveLocationActiveBooking,
    fullName,
    navigate,
    phoneNumber,
    queue,
    selectedLocation,
    selectedServiceId,
    services,
    zaloUserId,
  ]);
const enqueueTicketStatusAlert =
  useCallback(
      (
        refreshed: QmsTicketDto,
      ): void => {
      const waitingBeforeCount =
        getWaitingBeforeCount(refreshed);

      const nearTurnAlertId =
        `near-turn-${refreshed.ticketId}`;

      const calledAlertId =
        `called-${refreshed.ticketId}`;

      if (
        refreshed.status === 'WAITING' &&
        waitingBeforeCount === 1 &&
        !ticketAlertIds.current.has(
          nearTurnAlertId,
        )
      ) {
        ticketAlertIds.current.add(
          nearTurnAlertId,
        );

        persistTicketAlertIds(
          ticketAlertIds.current,
        );

        setToastQueue((current) => [
          ...current,
          {
            toastId: nearTurnAlertId,
            title: 'Sắp đến lượt',
            message: hasText(
              refreshed.ticketNumber,
            )
              ? `Phiếu ${formatTicketNumber(
                refreshed.ticketNumber,
              )} chỉ còn 1 số phía trước. Vui lòng chuẩn bị.`
              : 'Chỉ còn 1 số phía trước. Vui lòng chuẩn bị.',
          },
        ].slice(-3));
      }

      const isCalled =
        refreshed.status === 'CALLED' ||
        refreshed.status === 'CALLING';
      if (refreshed.status === 'CANCELLED') {
        ticketAlertIds.current.delete(
          `called-${refreshed.ticketId}`,
        );

        ticketAlertIds.current.delete(
          `near-turn-${refreshed.ticketId}`,
        );

        persistTicketAlertIds(
          ticketAlertIds.current,
        );

        return;
      }
      if (
        isCalled &&
        !ticketAlertIds.current.has(
          calledAlertId,
        )
      ) {
        ticketAlertIds.current.add(
          calledAlertId,
        );

        persistTicketAlertIds(
          ticketAlertIds.current,
        );

        setToastQueue((current) => [
          ...current,
          {
            toastId: calledAlertId,
            title: 'Đã đến lượt',
            message: hasText(
              refreshed.counterName,
            )
              ? `Mời phiếu ${formatTicketNumber(
                  refreshed.ticketNumber,
                )} đến ${refreshed.counterName}.`
              : `Đã đến lượt phiếu ${formatTicketNumber(
                  refreshed.ticketNumber,
                )}.`
          },
        ].slice(-3));
      }
    },
    [],
  );
  const refreshCurrentBookingStatus =
  useCallback(async () => {
    const booking = currentBooking;

    if (
      bookingStatusInFlight.current ||
      booking === null ||
      !hasText(booking.ticketId) ||
      !hasText(booking.locationId)
    ) {
      return;
    }

    bookingStatusInFlight.current = true;

    try {
      const refreshed =
        await queue.getBookingStatus({
          locationId: booking.locationId,
          ticketId: booking.ticketId,
        });
      enqueueTicketStatusAlert(refreshed);
      setCurrentBooking((current) => {
        if (
          current === null ||
          current.ticketId !== refreshed.ticketId
        ) {
          return current;
        }

        return mergeTicketStatus(
          current,
          refreshed,
        );
      });

      setLocationActiveBooking((current) => {
        if (
          current === null ||
          current.ticketId !== refreshed.ticketId
        ) {
          return current;
        }

        return mergeTicketStatus(
          current,
          refreshed,
        );
      });

      setBookingHistory((current) =>
        current.map((ticket) =>
          ticket.ticketId === refreshed.ticketId
            ? mergeTicketStatus(
                ticket,
                refreshed,
              )
            : ticket,
        ),
      );
    } catch (caught) {
      /*
       * Polling lỗi tạm thời không được:
       * - xóa phiếu hiện tại;
       * - mở banner lỗi mỗi 5 giây;
       * - thay trạng thái bằng UNKNOWN.
       */
      if (
        caught instanceof QmsApiError &&
        caught.kind === 'REQUEST_ABORTED'
      ) {
        return;
      }

      console.debug(
        '[QMS] TICKET STATUS POLL FAILED',
        {
          errorKind:
            caught instanceof QmsApiError
              ? caught.kind
              : 'UNKNOWN',
        },
      );
    } finally {
      bookingStatusInFlight.current = false;
    }
  }, [
  currentBooking,
  enqueueTicketStatusAlert,
  queue,
]);
useAutoRefresh(
  currentBooking !== null &&
    !isTerminalTicketStatus(
      currentBooking.status,
    ) &&
    hasText(currentBooking.ticketId) &&
    hasText(currentBooking.locationId),
  BOOKING_POLL_INTERVAL_MS,
  () => {
    void refreshCurrentBookingStatus();
  },
);
  const cancelCurrentBooking = useCallback(async () => {
    if (bookingInFlight.current || currentBooking === null || !currentBooking.canCancel) {
      return;
    }
    if (!window.confirm('Bạn có chắc muốn hủy lượt này?')) {
      return;
    }
    bookingInFlight.current = true;
    setLoading('booking-detail');
    setError(null);
    try {
      const cancelled = await queue.cancelTicket(currentBooking.ticketId, requestController.current?.signal);
      setCurrentBooking(cancelled);
      setBookingHistory((current) => [cancelled, ...current.filter((item) => item.ticketId !== cancelled.ticketId)]);
    } catch (caught) {
      setError(mapApiError(caught, 'booking-detail'));
    } finally {
      bookingInFlight.current = false;
      setLoading(null);
    }
  }, [currentBooking, queue]);

  const cancelLocationActiveBooking = useCallback(async () => {
    if (bookingInFlight.current || locationActiveBooking === null || !locationActiveBooking.canCancel) {
      return;
    }
    if (!window.confirm('Bạn có chắc muốn hủy lượt này?')) {
      return;
    }
    bookingInFlight.current = true;
    setLoading('booking-detail');
    setError(null);
    try {
      const cancelled = await queue.cancelTicket(locationActiveBooking.ticketId, requestController.current?.signal);
      setLocationActiveBooking(null);
      if (currentBooking?.ticketId === cancelled.ticketId) {
        setCurrentBooking(cancelled);
      }
      setBookingHistory((current) => [cancelled, ...current.filter((item) => item.ticketId !== cancelled.ticketId)]);
    } catch (caught) {
      setError(mapApiError(caught, 'booking'));
    } finally {
      bookingInFlight.current = false;
      setLoading(null);
    }
  }, [currentBooking, locationActiveBooking, queue]);

  const handleBookingDateChange = useCallback((value: string) => {
    const nextSelection = clampBookingSelection(value, bookingTime);
    setBookingDate(nextSelection.bookingDate);
    setBookingTime(nextSelection.bookingTime);
    setBookingSuggestion(null);
    if (isStrictBookingTimeValid(nextSelection.bookingDate, nextSelection.bookingTime)) {
      setBookingToastMessage(null);
    }
  }, [bookingTime]);

  const handleBookingTimeChange = useCallback((value: string) => {
    setBookingTime(value);
    setBookingSuggestion(null);
    if (isStrictBookingTimeValid(bookingDate, value)) {
      setBookingToastMessage(null);
    }
  }, [bookingDate]);

  const applyBookingSuggestion = useCallback(() => {
    if (bookingSuggestion === null) {
      return;
    }
    setBookingDate(bookingSuggestion.suggestedDate);
    setBookingTime(bookingSuggestion.suggestedTime);
    setBookingSuggestion(null);
    setBookingToastMessage(null);
  }, [bookingSuggestion]);

  const openWebsite = useCallback(() => {
    void openExternalUrl(ORGANIZATION_WEBSITE)
      .then((opened) => {
        if (!opened) {
          setExternalLinkErrorMessage('Không mở được liên kết. Vui lòng thử lại.');
        }
      })
      .catch(() => {
        setExternalLinkErrorMessage('Không mở được liên kết. Vui lòng thử lại.');
      });
  }, []);

  const dismissNotification = useCallback(() => {
    if (activeNotification === null) {
      return;
    }
    queuedNotificationIds.current.delete(activeNotification.notificationId);
    seenNotificationIds.current.add(activeNotification.notificationId);
    persistSeenNotificationIds(seenNotificationIds.current);
    setActiveNotification(null);
  }, [activeNotification]);

  const dismissToast = useCallback((toastId: string) => {
    setToastQueue((current) => {
      const toast = current.find((item) => item.toastId === toastId);
      if (toast?.sourceNotificationId !== undefined) {
        queuedNotificationIds.current.delete(toast.sourceNotificationId);
        seenNotificationIds.current.add(toast.sourceNotificationId);
        persistSeenNotificationIds(seenNotificationIds.current);
      }
      return current.filter((item) => item.toastId !== toastId);
    });
  }, []);

  const openNationalPortal = useCallback(() => {
    void openExternalUrl('https://dichvucong.gov.vn/')
      .then((opened) => {
        if (!opened) {
          setExternalLinkErrorMessage('Không mở được liên kết. Vui lòng thử lại.');
        }
      })
      .catch(() => {
        setExternalLinkErrorMessage('Không mở được liên kết. Vui lòng thử lại.');
      });
  }, []);

  const openDocument = useCallback((document: LocationDocumentModel) => {
    if (document.url !== null) {
      void openExternalUrl(document.url);
    }
  }, []);

  const retry = useCallback(() => {
    if (error === null) {
      return;
    }
    if (error.retryTarget === 'locations') {
      void loadLocations();
      return;
    }
    if (error.retryTarget === 'areas' && selectedLocation !== null) {
      void loadAreas(selectedLocation);
      return;
    }
    if (error.retryTarget === 'services' && selectedLocation !== null) {
      void loadServices();
      return;
    }
    if (error.retryTarget === 'queue' && selectedLocation !== null) {
      void loadQueue(selectedLocation.id, 'initial');
      return;
    }
    if (error.retryTarget === 'history' && selectedLocation !== null) {
      void loadHistory(selectedLocation.id, 'initial');
      return;
    }
    if (error.retryTarget === 'documents' && selectedLocation !== null) {
      void loadDocuments(selectedLocation.id);
    }
  }, [error, loadAreas, loadDocuments, loadHistory, loadLocations, loadQueue, loadServices, selectedLocation]);

  const runtimeMessage =
    runtimeState.phase === 'initializing'
      ? 'Đang khởi tạo...'
      : null;

  void [
    areas,
    services,
    bookingHistory,
    queueStatus,
    setFullName,
    historySyncMessage,
    queueSyncMessage,
    loadNotifications,
    createBooking,
    cancelCurrentBooking,
    cancelLocationActiveBooking,
    handleBookingDateChange,
    handleBookingTimeChange,
    applyBookingSuggestion,
  ];

  return (
    <main className="app-shell">
      {runtimeMessage === null ? null : (
        <section className="runtime-strip" aria-label="Trạng thái runtime">
          {runtimeMessage}
        </section>
      )}
      {error !== null && error.retryTarget !== 'areas' && error.retryTarget !== 'services' && error.retryTarget !== 'booking'
        ? <ErrorBanner error={error} onRetry={retry} />
        : null}
      {screen === 'home' ? (
        <HomeBannerV2
          onGoBooking={() => navigate('locations')}
          onGoHistory={() => {
            navigate('current-booking');
          }}
          onGoQueue={() => {
            navigate('queue');
            if (selectedLocation !== null) {
              void loadQueue(selectedLocation.id);
            }
          }}
          onGoDocuments={() => navigate('documents-locations')}
          onOpenNationalPortal={openNationalPortal}
          onOpenWebsite={openWebsite}
          externalLinkErrorMessage={externalLinkErrorMessage}
          onDismissExternalLinkError={() => setExternalLinkErrorMessage(null)}
        />
      ) : null}
      {screen === 'locations' ? (
        <section className="flow-screen">
          <header className="screen-header">
            <button type="button" className="back-button" onClick={() => setScreen('home')} aria-label="Quay lại"><BackIcon /></button>
            <div>
              <p className="screen-title">Đặt số trực tuyến</p>
              <h1>Chọn đơn vị</h1>
              <p>Chọn địa điểm để tiếp tục</p>
            </div>
          </header>
          {loading === 'locations' ? <LoadingState label="Đang tải danh sách địa điểm..." /> : null}
          <LocationPicker locations={locations} onSelect={(location) => {
            setSelectedLocation(location);
            navigate('booking');
            void loadAreas(location);
          }} />
        </section>
      ) : null}
      {screen === 'booking' ? (
        selectedLocation === null ? null : (
          <BookingScreen
            location={selectedLocation}
            services={services}
            activeBooking={
              effectiveLocationActiveBooking
            }
            selectedServiceId={selectedServiceId}
            fullName={fullName}
            phoneNumber={phoneNumber}
            dateOfBirth={dateOfBirth}
            bookingDate={bookingDate}
            bookingTime={bookingTime}
            loadingService={loading === 'services'}
            submitting={loading === 'booking'}
            cancellingBooking={loading === 'booking-detail'}
            serviceError={error?.retryTarget === 'services' ? error : null}
            userInfoStatus={zaloUserInfoStatus}
            userInfoMessage={zaloUserInfoMessage}
            bookingToastMessage={bookingToastMessage}
            onBack={() => setScreen('locations')}
            onSelectService={setSelectedServiceId}
            onFullNameChange={handleFullNameChange}
            onPhoneNumberChange={
              handlePhoneNumberChange
            }
            onDateOfBirthChange={
              handleDateOfBirthChange
            }
            onRequestUserInfo={handleRequestUserInfo}
            onBookingDateChange={handleBookingDateChange}
            onBookingTimeChange={handleBookingTimeChange}
            onCancelActiveBooking={cancelLocationActiveBooking}
            onDismissBookingToast={() => setBookingToastMessage(null)}
            onSubmit={createBooking}
            onRetry={retry}
          />
        )
      ) : null}
      {screen === 'current-booking' ? (
        currentBooking === null ? (
          <CurrentBookingEmptyScreen onBack={() => setScreen('home')} />
        ) : (
          <BookingDetailScreen
            booking={currentBooking}
            cancelling={loading === 'booking-detail'}
            refreshingStatus={loading === 'booking-detail'}
            statusMessage={bookingToastMessage}
            onCancel={() => void cancelCurrentBooking()}
            onRefreshStatus={() => void refreshCurrentBookingStatus()}
            onDismissStatusMessage={() => setBookingToastMessage(null)}
            onHome={() => navigate('home')}
          />
        )
      ) : null}
      {screen === 'history' ? (
        <FeatureUnavailableScreen
          title="Lịch sử đặt số"
          subtitle="Chức năng đang được cập nhật"
          onBack={() => setScreen('home')}
        />
      ) : null}
      {screen === 'queue' ? (
        <QueueScreen
          locations={locations}
          location={selectedLocation}
          queueStatus={queueStatus}
          serviceCounters={serviceCounters}
          currentBooking={currentBooking}
          loading={loading === 'queue'}
          syncMessage={queueSyncMessage}
          onBack={() => setScreen('home')}
          onSelectLocation={(location) => {
            setSelectedLocation(location);
            void loadQueue(location.id);
          }}
          onRefresh={() => {
            if (selectedLocation !== null && loading !== 'queue' && queueController.current === null) {
              void loadQueue(selectedLocation.id);
            }
          }}
        />
      ) : null}
      {screen === 'documents-locations' || screen === 'documents' ? (
        <DocumentsScreen
          locations={locations}
          location={screen === 'documents' ? selectedLocation : null}
          documents={locationDocuments}
          procedures={locationProcedures}
          loading={loading === 'documents'}
          onBack={() => navigate(screen === 'documents' ? 'documents-locations' : 'home')}
          onSelectLocation={(location) => {
            navigate('documents');
            void loadDocuments(location.id);
          }}
          onShowLocationList={() => navigate('documents-locations')}
          onOpenDocument={openDocument}
        />
      ) : null}
      {loading === 'bootstrap' ? <LoadingState label="Đang tải danh mục..." /> : null}
      {toastQueue.length === 0 ? null : (
        <section className="notification-toast-stack" aria-label="Thông báo nhanh">
          {toastQueue.map((toast) => (
            <NotificationToast key={toast.toastId} toast={toast} onDismiss={dismissToast} />
          ))}
        </section>
      )}
      {activeNotification === null ? null : (
        <NotificationPopup
          notification={activeNotification}
          onDismiss={dismissNotification}
        />
      )}
    </main>
  );
}
