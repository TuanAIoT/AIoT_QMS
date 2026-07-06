import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  createQmsApiClient,
  QmsApiError,
  type QmsAreaDto,
  type QmsBookingApiClient,
  type QmsLocationDocumentDto,
  type QmsLocationDto,
  type QmsNotificationDto,
  type QmsQueueStatusDto,
  type QmsServiceDto,
  type QmsTicketDto,
} from './qms-api';
import QRCode from './qrcode';
import { getRuntimeConfig, initializeZaloRuntime, openExternalUrl, type ZaloRuntimeState } from './runtime';
import './styles.css';

export const APP_NAME = 'AIoT JSC QMS';
export const APP_SUBTITLE = 'Ứng dụng đặt số và tra cứu online';
export const ORGANIZATION_NAME = 'Công ty Cổ phần hệ thống AIoT';
export const ORGANIZATION_WEBSITE = 'https://aiots.vn';
export const ORGANIZATION_EMAIL = 'aiot@aiots.vn';
export const ORGANIZATION_HOTLINES = ['097 186 8316', '0839 799 889'] as const;
export const ORGANIZATION_ADDRESS = 'VPGD: Số A21-TT9 Đường Foresa 1 KĐT Xuân Phương, Phường Xuân Phương, Hà Nội.';

export const QUEUE_POLL_INTERVAL_MS = 3_000;
export const BOOKING_POLL_INTERVAL_MS = 5_000;
export const NOTIFICATION_POLL_INTERVAL_MS = 5_000;
export const TOAST_AUTO_DISMISS_MS = 5_000;

type Screen = 'home' | 'locations' | 'booking' | 'current-booking' | 'history' | 'queue' | 'documents-locations' | 'documents';
type LoadingTarget = 'bootstrap' | 'locations' | 'areas' | 'services' | 'booking' | 'queue' | 'history' | 'booking-detail' | 'documents' | null;
type RetryTarget = Exclude<LoadingTarget, null>;
type RefreshMode = 'initial' | 'background';
type TimePickerMode = 'select' | 'native';

interface UiError {
  readonly code: 'CONFIGURATION_ERROR' | 'REQUEST_ABORTED' | 'AUTH_FAILED' | 'SCHEMA_ERROR' | 'NETWORK_ERROR';
  readonly message: string;
  readonly retryTarget: RetryTarget;
}

interface LocationModel {
  readonly id: string;
  readonly name: string;
  readonly address: string;
}

interface AreaModel {
  readonly id: string;
  readonly name: string;
}

interface ServiceModel {
  readonly id: string;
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
  readonly updatedAt: string;
}

interface BookingSuggestionState {
  readonly message: string;
  readonly suggestedDate: string;
  readonly suggestedTime: string;
}

const SEEN_NOTIFICATION_STORAGE_KEY = 'qms_seen_notification_ids';

interface AppToast {
  readonly toastId: string;
  readonly title: string;
  readonly message: string;
  readonly sourceNotificationId?: string;
}

interface AppProps {
  readonly apiClient?: QmsBookingApiClient;
  readonly initializeRuntime?: () => Promise<ZaloRuntimeState>;
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Không xác định'
    : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(date);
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

function mapLocationDocument(dto: QmsLocationDocumentDto): LocationDocumentModel {
  return {
    id: dto.documentId,
    title: dto.title,
    description: dto.description,
    documentType: dto.documentType,
    url: dto.url,
    content: dto.content,
    updatedAt: dto.updatedAt,
  };
}

function mapLocation(dto: QmsLocationDto): LocationModel {
  return { id: dto.locationId, name: dto.locationName, address: dto.address };
}

function mapArea(dto: QmsAreaDto): AreaModel {
  return { id: dto.areaId, name: dto.areaName };
}

function mapService(dto: QmsServiceDto): ServiceModel {
  return { id: dto.serviceId, name: dto.serviceName, code: dto.serviceCode, areaId: dto.areaId, description: dto.description };
}

function mapApiError(error: unknown, retryTarget: RetryTarget): UiError {
  if (error instanceof QmsApiError) {
    if (error.kind === 'CONFIGURATION_ERROR') {
      return { code: 'CONFIGURATION_ERROR', message: error.message, retryTarget };
    }
    if (error.kind === 'REQUEST_ABORTED') {
      return { code: 'REQUEST_ABORTED', message: error.message, retryTarget };
    }
    if (error.kind === 'HTTP_ERROR' && error.status === 401) {
      return { code: 'AUTH_FAILED', message: error.message, retryTarget };
    }
    if (error.kind === 'HTTP_ERROR' && error.serverCode === 'ACTIVE_BOOKING_EXISTS') {
      return {
        code: 'NETWORK_ERROR',
        message: 'Bạn đã có số đang hoạt động tại đơn vị này. Vui lòng hủy số cũ trước khi đặt số mới.',
        retryTarget,
      };
    }
    if (error.kind === 'INVALID_RESPONSE') {
      return { code: 'SCHEMA_ERROR', message: 'Dữ liệu từ máy chủ thử nghiệm không đúng định dạng.', retryTarget };
    }
    return { code: 'NETWORK_ERROR', message: error.message, retryTarget };
  }
  return { code: 'NETWORK_ERROR', message: 'Không kết nối được máy chủ thử nghiệm.', retryTarget };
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

function clearSeenNotificationIds(): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(SEEN_NOTIFICATION_STORAGE_KEY);
  } catch {
    // Ignore localStorage write failures in the mock UI.
  }
}

function getNotificationPriority(notification: QmsNotificationDto): number {
  if (notification.reason === 'CALLED') {
    return 0;
  }
  if (notification.reason === 'NEAR_TURN_QUEUE') {
    return 1;
  }
  return 2;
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

function isModalNotification(notification: QmsNotificationDto): boolean {
  return notification.reason === 'CALLED';
}

function toToastModel(notification: QmsNotificationDto): AppToast {
  return {
    toastId: `notification-${notification.notificationId}`,
    title: getNotificationTitle(notification),
    message: notification.message,
    sourceNotificationId: notification.notificationId,
  };
}

function useAutoRefresh(enabled: boolean, intervalMs: number, onRefresh: () => void): void {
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
    const intervalId = window.setInterval(runRefresh, intervalMs);
    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'visible') {
        runRefresh();
      }
    };
    const handleFocus = (): void => {
      runRefresh();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [enabled, intervalMs]);
}

function HomeBanner({ onGoBooking, onGoHistory, onGoQueue }: { readonly onGoBooking: () => void; readonly onGoHistory: () => void; readonly onGoQueue: () => void; }) {
  return (
    <section className="home-screen">
      <div className="experiment-badge">Chế độ thử nghiệm</div>
      <header className="hero-banner">
        <div>
          <h1>{APP_NAME}</h1>
          <p className="hero-subtitle">{APP_SUBTITLE}</p>
        </div>
      </header>
      <section className="menu-grid">
        <button type="button" className="menu-card" onClick={onGoBooking}><span className="menu-card-heading"><span className="menu-card-icon" aria-hidden="true">📅</span><strong>Đặt số trực tuyến</strong></span><span>Chọn đơn vị và lĩnh vực</span></button>
        <button type="button" className="menu-card" onClick={onGoHistory}><span className="menu-card-heading"><span className="menu-card-icon" aria-hidden="true">📘</span><strong>Số đã đặt</strong></span><span>Xem phiếu đang hoạt động</span></button>
        <button type="button" className="menu-card" onClick={onGoQueue}><span className="menu-card-heading"><span className="menu-card-icon" aria-hidden="true">🌐</span><strong>Tình hình số thứ tự</strong></span><span>Theo dõi quầy và số chờ</span></button>
      </section>
      <section className="section-block">
        <article className="contact-card">
          <div className="contact-copy">
            <strong>{ORGANIZATION_NAME}</strong>
            <p>Website: <a href={ORGANIZATION_WEBSITE} target="_blank" rel="noreferrer">{ORGANIZATION_WEBSITE}</a></p>
            <p>Email: <a className="plain-contact-link" href={`mailto:${ORGANIZATION_EMAIL}`}>{ORGANIZATION_EMAIL}</a></p>
            <p>Hotline/Zalo:{' '}{ORGANIZATION_HOTLINES.map((phone, index) => <span key={phone}>{index > 0 ? ' | ' : ''}<a className="plain-contact-link" href={`tel:${phone.replace(/\s+/g, '')}`}>{phone}</a></span>)}</p>
            <p>{ORGANIZATION_ADDRESS}</p>
          </div>
          <img className="company-logo" src="/aiot-logo-placeholder.png" alt="Logo AIoT" />
        </article>
      </section>
    </section>
  );
}
void HomeBanner;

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
      <div className="experiment-badge">Chế độ thử nghiệm</div>
      <header className="hero-banner">
        <div className="hero-copy">
          <h1>{APP_NAME}</h1>
          <p className="hero-subtitle">{APP_SUBTITLE}</p>
        </div>
        <img className="hero-logo" src="/aiot-logo-placeholder.png" alt="Logo AIoT" />
      </header>
      <section className="menu-grid">
        <button type="button" className="menu-card" onClick={onGoBooking}><span className="menu-card-heading"><span className="menu-card-icon" aria-hidden="true">📋</span><strong>Đặt số trực tuyến</strong></span><span>Chọn đơn vị và lĩnh vực</span></button>
        <button type="button" className="menu-card" onClick={onGoHistory}><span className="menu-card-heading"><span className="menu-card-icon" aria-hidden="true">📘</span><strong>Số đã đặt</strong></span><span>Xem phiếu đang hoạt động</span></button>
        <button type="button" className="menu-card" onClick={onGoQueue}><span className="menu-card-heading"><span className="menu-card-icon" aria-hidden="true">🌐</span><strong>Tình hình số thứ tự</strong></span><span>Theo dõi quầy và số chờ</span></button>
        <button type="button" className="menu-card" onClick={onGoDocuments}><span className="menu-card-heading"><span className="menu-card-icon" aria-hidden="true">📄</span><strong>Xem tài liệu của đơn vị</strong></span><span>Hướng dẫn hồ sơ, biểu mẫu và tài liệu liên quan</span></button>
        <button type="button" className="menu-card" onClick={onOpenNationalPortal}><span className="menu-card-heading"><span className="menu-card-icon" aria-hidden="true">🏛️</span><strong>Cổng dịch vụ công quốc gia</strong></span><span>Mở dichvucong.gov.vn trong ứng dụng</span></button>
      </section>
      {externalLinkErrorMessage === null ? null : <BookingToast message={externalLinkErrorMessage} onClose={onDismissExternalLinkError} />}
      <section className="section-block">
        <article className="contact-card">
          <div className="contact-header">
            <strong>{ORGANIZATION_NAME}</strong>
            <img className="company-logo" src="/aiot-logo-placeholder.png" alt="Logo AIoT" />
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
          ? 'Cấu hình chưa đầy đủ'
          : error.code === 'REQUEST_ABORTED'
            ? 'Yêu cầu đã bị hủy'
            : error.code === 'AUTH_FAILED'
              ? 'Xác thực không thành công'
              : error.code === 'SCHEMA_ERROR'
                ? 'Dữ liệu từ máy chủ thử nghiệm không đúng định dạng'
                : 'Không kết nối được máy chủ thử nghiệm'}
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
  readonly onDismiss: (toastId: string) => void;
}) {
  return (
    <article className="notification-toast" role="status" aria-live="polite">
      <div className="notification-toast-copy">
        <strong>{toast.title}</strong>
        <p>{toast.message}</p>
      </div>
      <button
        type="button"
        className="notification-toast-close"
        aria-label={`Đóng ${toast.title}`}
        onClick={() => onDismiss(toast.toastId)}
      >
        ×
      </button>
    </article>
  );
}

function LoadingState({ label }: { readonly label: string }) {
  return <section className="loading-card" role="status" aria-live="polite"><p>{label}</p></section>;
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
      <div className="location-list">
        {locations.map((location) => (
          <button key={location.id} type="button" className="location-card" onClick={() => onSelect(location)}>
            <span className="location-copy">
              <strong>{location.name}</strong>
              <span>{location.address}</span>
            </span>
            <span className="location-arrow" aria-hidden="true">→</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function BookingScreen({
  location,
  areas,
  services,
  activeBooking,
  selectedAreaId,
  selectedServiceId,
  fullName,
  bookingDate,
  bookingTime,
  loadingArea,
  loadingService,
  submitting,
  cancellingBooking,
  areaError,
  serviceError,
  bookingToastMessage,
  onBack,
  onSelectArea,
  onSelectService,
  onFullNameChange,
  onBookingDateChange,
  onBookingTimeChange,
  onCancelActiveBooking,
  onDismissBookingToast,
  onSubmit,
  onRetry,
}: {
  readonly location: LocationModel;
  readonly areas: readonly AreaModel[];
  readonly services: readonly ServiceModel[];
  readonly activeBooking: QmsTicketDto | null;
  readonly selectedAreaId: string;
  readonly selectedServiceId: string;
  readonly fullName: string;
  readonly bookingDate: string;
  readonly bookingTime: string;
  readonly loadingArea: boolean;
  readonly loadingService: boolean;
  readonly submitting: boolean;
  readonly cancellingBooking: boolean;
  readonly areaError: UiError | null;
  readonly serviceError: UiError | null;
  readonly bookingToastMessage: string | null;
  readonly onBack: () => void;
  readonly onSelectArea: (areaId: string) => void;
  readonly onSelectService: (serviceId: string) => void;
  readonly onFullNameChange: (value: string) => void;
  readonly onBookingDateChange: (value: string) => void;
  readonly onBookingTimeChange: (value: string) => void;
  readonly onCancelActiveBooking: () => void;
  readonly onDismissBookingToast: () => void;
  readonly onSubmit: () => void;
  readonly onRetry: () => void;
}) {
  const today = new Date();
  const minBookingTime = getMinBookingTime(bookingDate);
  const bookingTimeValid = isStrictBookingTimeValid(bookingDate, bookingTime);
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
        <button type="button" className="back-button" onClick={onBack} aria-label="Quay lại">←</button>
        <div className="screen-header-copy location-hero-copy">
          <h1>{location.name}</h1>
          <p className="location-hero-address">{location.address}</p>
        </div>
      </header>

      <section className="section-block">
        <SectionTitle title="Lĩnh vực" />
        {loadingArea ? <LoadingState label="Đang tải lĩnh vực..." /> : null}
        {areaError === null ? null : <section className="inline-error" role="alert"><p>{areaError.message}</p><button type="button" onClick={onRetry}>Thử lại</button></section>}
        {!loadingArea && areaError === null && areas.length === 0 ? <p className="empty-inline">Chưa có lĩnh vực khả dụng.</p> : null}
        <div className="service-list">
          {areas.map((area) => (
            <button
              key={area.id}
              type="button"
              className={`area-card ${selectedAreaId === area.id ? 'selected' : ''}`}
              onClick={() => onSelectArea(area.id)}
              aria-pressed={selectedAreaId === area.id}
            >
              <strong className="area-name">{area.name}</strong>
              <span className="area-action">{selectedAreaId === area.id ? 'Đã chọn' : 'Chọn'}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="section-block">
        <SectionTitle title="Dịch vụ" />
        {loadingService ? <LoadingState label="Đang tải dịch vụ..." /> : null}
        {serviceError === null ? null : <section className="inline-error" role="alert"><p>{serviceError.message}</p><button type="button" onClick={onRetry}>Thử lại</button></section>}
        {!loadingService && serviceError === null && !hasText(selectedAreaId) ? <p className="empty-inline">Chọn lĩnh vực để tải dịch vụ.</p> : null}
        {!loadingService && serviceError === null && hasText(selectedAreaId) && services.length === 0 ? <p className="empty-inline">Chưa có dịch vụ khả dụng.</p> : null}
        <div className="service-list">
          {services.map((service) => (
            <button key={service.id} type="button" className={`service-card ${selectedServiceId === service.id ? 'selected' : ''}`} onClick={() => onSelectService(selectedServiceId === service.id ? '' : service.id)} aria-pressed={selectedServiceId === service.id}>
              <span className="service-code">{service.code}</span>
              <span className="service-copy">
                <strong>{service.name}</strong>
                <span>{service.description ?? 'Dịch vụ mô phỏng'}</span>
              </span>
              <span className="service-state">{selectedServiceId === service.id ? 'Bỏ chọn' : 'Chọn'}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="section-block">
        <SectionTitle title="Thông tin người đăng ký" />
        <label htmlFor="full-name">Họ và tên</label>
        <input id="full-name" value={fullName} onChange={(event) => onFullNameChange(event.target.value)} placeholder="Nhập họ và tên" />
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
        {bookingToastMessage === null ? null : <BookingToast message={bookingToastMessage} onClose={onDismissBookingToast} />}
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
      </section>

      {activeBooking === null ? null : (
        <section className="section-block warning-card" role="status">
          <strong>Bạn đã có số đang hoạt động tại đơn vị này. Vui lòng hủy số cũ trước khi đặt số mới.</strong>
          <dl className="compact-ticket-grid">
            <div><dt>Số phiếu</dt><dd>#{activeBooking.ticketNumber}</dd></div>
            <div><dt>Dịch vụ</dt><dd>{activeBooking.serviceName}</dd></div>
            <div><dt>Ngày giờ</dt><dd>{formatBookingSlot(activeBooking.bookingDate, activeBooking.bookingTime)}</dd></div>
            <div><dt>Trạng thái</dt><dd>{activeBooking.status}</dd></div>
          </dl>
          <button type="button" className="danger-button" onClick={onCancelActiveBooking} disabled={cancellingBooking || !activeBooking.canCancel}>
            {cancellingBooking ? 'Đang hủy...' : 'Hủy số hiện tại'}
          </button>
        </section>
      )}

      <button type="button" className="primary-button" onClick={onSubmit} disabled={submitting || activeBooking !== null || !hasText(fullName) || !hasText(bookingDate) || !bookingTimeValid || !hasText(selectedAreaId) || !hasText(selectedServiceId)}>
        {submitting ? 'Đang đặt số...' : 'Xác nhận đặt số'}
      </button>
    </section>
  );
}

export function BookingDetailScreen({
  booking,
  cancelling,
  onCancel,
  onHome,
}: {
  readonly booking: QmsTicketDto;
  readonly cancelling: boolean;
  readonly onCancel: () => void;
  readonly onHome: () => void;
}) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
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
        <button type="button" className="back-button" onClick={onHome} aria-label="Quay lại">←</button>
        <div>
          <p className="screen-title">Số đã đặt</p>
          <h1>Phiếu đăng ký</h1>
          <p>Thông tin chi tiết lượt đặt của bạn</p>
        </div>
      </header>
      <section className="status-pill confirmed">Đã xác nhận</section>
      <section className="qr-card">
        {qrUrl !== null ? <img src={qrUrl} alt="Mã QR của phiếu" /> : <span>Đang tạo QR...</span>}
      </section>
      <section className="ticket-detail-card">
        <h2>#{booking.ticketNumber}</h2>
        <dl>
          <div><dt>Mã phiếu</dt><dd>{booking.ticketId}</dd></div>
          <div><dt>Đơn vị</dt><dd>{booking.locationName}</dd></div>
          <div><dt>Lĩnh vực</dt><dd>{booking.areaName}</dd></div>
          <div><dt>Dịch vụ</dt><dd>{booking.serviceName}</dd></div>
          <div><dt>Ngày đăng ký</dt><dd>{formatBookingSlot(booking.bookingDate, booking.bookingTime)}</dd></div>
          <div><dt>Thời gian tạo</dt><dd>{formatDateTime(booking.createdAt)}</dd></div>
          <div><dt>Trạng thái</dt><dd>{booking.status}</dd></div>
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
        <button type="button" className="back-button" onClick={onBack} aria-label="Quay lại">←</button>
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
          <h2>Chưa có phiếu đang hoạt động</h2>
          <p>Hãy tạo một lượt đặt mới để hiển thị phiếu hiện tại.</p>
        </section>
      ) : (
        <article className="history-ticket-card current">
          <strong>#{currentBooking.ticketNumber}</strong>
          <dl>
            <div><dt>Đơn vị</dt><dd>{currentBooking.locationName}</dd></div>
            <div><dt>Lĩnh vực</dt><dd>{currentBooking.areaName}</dd></div>
            <div><dt>Dịch vụ</dt><dd>{currentBooking.serviceName}</dd></div>
            <div><dt>Ngày đặt</dt><dd>{formatBookingSlot(currentBooking.bookingDate, currentBooking.bookingTime)}</dd></div>
            <div><dt>Trạng thái</dt><dd>{currentBooking.status}</dd></div>
          </dl>
          <button type="button" className="secondary-button" onClick={onViewCurrent}>Xem chi tiết / QR</button>
        </article>
      )}
      <section className="section-block">
        <SectionTitle title="Lịch sử đặt số" subtitle="Các phiếu trước" />
        {history.length === 0 ? <article className="empty-card"><p>Chưa có lịch sử đặt số.</p></article> : history.map((ticket) => (
          <article key={ticket.ticketId} className="history-ticket-card">
            <strong>#{ticket.ticketNumber}</strong>
            <dl>
              <div><dt>Đơn vị</dt><dd>{ticket.locationName}</dd></div>
              <div><dt>Lĩnh vực</dt><dd>{ticket.areaName}</dd></div>
              <div><dt>Dịch vụ</dt><dd>{ticket.serviceName}</dd></div>
              <div><dt>Ngày đặt</dt><dd>{formatBookingSlot(ticket.bookingDate, ticket.bookingTime)}</dd></div>
              <div><dt>Trạng thái</dt><dd>{ticket.status}</dd></div>
            </dl>
          </article>
        ))}
      </section>
    </section>
  );
}

function QueueScreen({ locations, location, queueStatus, currentTicketId, loading, syncMessage, onBack, onSelectLocation }: { readonly locations: readonly LocationModel[]; readonly location: LocationModel | null; readonly queueStatus: QmsQueueStatusDto | null; readonly currentTicketId: string | null; readonly loading: boolean; readonly syncMessage: string | null; readonly onBack: () => void; readonly onSelectLocation: (location: LocationModel) => void; }) {
  const [expandedCounters, setExpandedCounters] = useState<ReadonlySet<string>>(() => new Set());
  const [showLocationList, setShowLocationList] = useState(location === null);
  const isMine = (ticketId: string): boolean => ticketId === currentTicketId;
  const canChangeLocation = location !== null && !showLocationList;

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
        <button type="button" className="back-button" onClick={onBack} aria-label="Quay lại">←</button>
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
                <span className="location-arrow" aria-hidden="true">→</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}
      {loading ? <LoadingState label="Đang tải tình hình..." /> : null}
      {!loading && location !== null && queueStatus?.counters.length === 0 ? <article className="empty-card"><p>Đơn vị chưa có quầy đang hoạt động.</p></article> : null}
      {queueStatus !== null && queueStatus.counters.length > 0 ? (
        <section className="section-block">
          <SectionTitle title="Danh sách quầy" subtitle="Quầy phục vụ" />
          <div className="counter-list">
            {queueStatus.counters.map((counter) => (
              <article key={counter.counterId} className="counter-card">
                <strong>{counter.counterName} - {counter.serviceName}</strong>
                <span>Trạng thái: {counter.status === 'OPEN' ? 'Đang hoạt động' : 'Tạm dừng'}</span>
                <span>Đang làm việc: {counter.currentTicket === null ? 'Chưa có' : <b className={isMine(counter.currentTicket.ticketId) ? 'my-ticket' : ''}>#{counter.currentTicket.ticketNumber}{isMine(counter.currentTicket.ticketId) ? ' · Phiếu của bạn' : ''}</b>}</span>
                <span>Tiếp theo: {counter.nextTicket === null ? 'Chưa có' : <b className={isMine(counter.nextTicket.ticketId) ? 'my-ticket' : ''}>#{counter.nextTicket.ticketNumber}{isMine(counter.nextTicket.ticketId) ? ' · Phiếu của bạn' : ''}</b>}</span>
                <span>Số đang chờ: {counter.waitingCount}</span>
                <button type="button" className="queue-toggle" aria-expanded={expandedCounters.has(counter.counterId)} onClick={() => setExpandedCounters((current) => {
                  const next = new Set(current);
                  if (next.has(counter.counterId)) next.delete(counter.counterId); else next.add(counter.counterId);
                  return next;
                })}>Danh sách chờ</button>
                {expandedCounters.has(counter.counterId) ? (
                  <div className="counter-waiting-list">
                    {counter.waitingTickets.length === 0 ? <span>Chưa có số chờ.</span> : counter.waitingTickets.map((ticket) => (
                      <span key={ticket.ticketId} className={isMine(ticket.ticketId) ? 'my-ticket' : ''}>#{ticket.ticketNumber}{isMine(ticket.ticketId) ? ' · Phiếu của bạn' : ''}</span>
                    ))}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </section>
  );
}

function DocumentsScreen({
  locations,
  location,
  documents,
  loading,
  onBack,
  onSelectLocation,
  onShowLocationList,
  onOpenDocument,
}: {
  readonly locations: readonly LocationModel[];
  readonly location: LocationModel | null;
  readonly documents: readonly LocationDocumentModel[];
  readonly loading: boolean;
  readonly onBack: () => void;
  readonly onSelectLocation: (location: LocationModel) => void;
  readonly onShowLocationList: () => void;
  readonly onOpenDocument: (document: LocationDocumentModel) => void;
}) {
  const canChangeLocation = location !== null;
  return (
    <section className="flow-screen">
      <header className="screen-header">
        <button type="button" className="back-button" onClick={onBack} aria-label="Quay lại">←</button>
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
      {location !== null && !loading && documents.length === 0 ? (
        <article className="empty-card">
          <h2>Chưa có tài liệu</h2>
          <p>Đơn vị này chưa có tài liệu hướng dẫn để hiển thị.</p>
        </article>
      ) : null}
      {location !== null && documents.length > 0 ? (
        <section className="section-block">
          <SectionTitle title="Tài liệu đang có" subtitle="Hồ sơ và biểu mẫu" />
          <div className="document-list">
            {documents.map((document) => (
              <article key={document.id} className="document-card">
                <div className="document-card-copy">
                  <strong>{document.title}</strong>
                  {document.description === null ? null : <p>{document.description}</p>}
                  <span>Cập nhật: {formatDateTime(document.updatedAt)}</span>
                  {document.documentType === 'TEXT' && document.content !== null ? (
                    <div className="document-text">{document.content}</div>
                  ) : null}
                </div>
                {document.documentType === 'TEXT' ? null : (
                  <button type="button" className="secondary-button document-open-button" onClick={() => onOpenDocument(document)}>
                    Mở tài liệu
                  </button>
                )}
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </section>
  );
}

export function App({ apiClient, initializeRuntime }: AppProps = {}) {
  const api = useMemo(() => apiClient ?? createQmsApiClient(), [apiClient]);
  const [runtimeState, setRuntimeState] = useState<ZaloRuntimeState>({ phase: 'initializing' });
  const [screen, setScreen] = useState<Screen>('home');
  const [loading, setLoading] = useState<LoadingTarget>('bootstrap');
  const [error, setError] = useState<UiError | null>(null);
  const [locations, setLocations] = useState<readonly LocationModel[]>([]);
  const [areas, setAreas] = useState<readonly AreaModel[]>([]);
  const [services, setServices] = useState<readonly ServiceModel[]>([]);
  const [currentBooking, setCurrentBooking] = useState<QmsTicketDto | null>(null);
  const [locationActiveBooking, setLocationActiveBooking] = useState<QmsTicketDto | null>(null);
  const [bookingHistory, setBookingHistory] = useState<readonly QmsTicketDto[]>([]);
  const [queueStatus, setQueueStatus] = useState<QmsQueueStatusDto | null>(null);
  const [locationDocuments, setLocationDocuments] = useState<readonly LocationDocumentModel[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<LocationModel | null>(null);
  const [selectedAreaId, setSelectedAreaId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [fullName, setFullName] = useState('');
  const [bookingDate, setBookingDate] = useState(() => getNextBookingSlot().bookingDate);
  const [bookingTime, setBookingTime] = useState(() => getNextBookingSlot().bookingTime);
  const [bookingToastMessage, setBookingToastMessage] = useState<string | null>(null);
  const [bookingSuggestion, setBookingSuggestion] = useState<BookingSuggestionState | null>(null);
  const [externalLinkErrorMessage, setExternalLinkErrorMessage] = useState<string | null>(null);
  const [activeNotification, setActiveNotification] = useState<QmsNotificationDto | null>(null);
  const [pendingNotifications, setPendingNotifications] = useState<readonly QmsNotificationDto[]>([]);
  const [toastQueue, setToastQueue] = useState<readonly AppToast[]>([]);
  const bookingInFlight = useRef(false);
  const requestController = useRef<AbortController | null>(null);
  const historyController = useRef<AbortController | null>(null);
  const queueController = useRef<AbortController | null>(null);
  const documentsController = useRef<AbortController | null>(null);
  const notificationsController = useRef<AbortController | null>(null);
  const seenNotificationIds = useRef<Set<string>>(loadSeenNotificationIds());
  const queuedNotificationIds = useRef<Set<string>>(new Set());
  const [historySyncMessage, setHistorySyncMessage] = useState<string | null>(null);
  const [queueSyncMessage, setQueueSyncMessage] = useState<string | null>(null);
  const navigate = useCallback((nextScreen: Screen) => {
    window.history.pushState({ qmsScreen: nextScreen }, '', window.location.href);
    setScreen(nextScreen);
  }, []);

  const loadLocations = useCallback(async () => {
    setLoading('locations');
    setError(null);
    try {
      const result = await api.getLocations(requestController.current?.signal);
      setLocations(result.map(mapLocation));
      return result;
    } catch (caught) {
      setError(mapApiError(caught, 'locations'));
      return [];
    } finally {
      setLoading(null);
    }
  }, [api]);

  const loadActiveBookingForLocation = useCallback(async (locationId: string, signal?: AbortSignal) => {
    if (!hasText(locationId)) {
      setLocationActiveBooking(null);
      return null;
    }
    try {
      const activeBooking = await api.getCurrentBooking(locationId, signal);
      setLocationActiveBooking(activeBooking);
      if (activeBooking !== null) {
        setCurrentBooking(activeBooking);
      }
      return activeBooking;
    } catch (caught) {
      setLocationActiveBooking(null);
      throw caught;
    }
  }, [api]);

  const loadAreas = useCallback(async (location: LocationModel) => {
    setLoading('areas');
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
      const [loadedAreas] = await Promise.all([
        api.getAreas(location.id, requestController.current?.signal),
        loadActiveBookingForLocation(location.id, requestController.current?.signal),
      ]);
      setAreas(loadedAreas.map(mapArea));
      return loadedAreas;
    } catch (caught) {
      setError(mapApiError(caught, 'areas'));
      return [] as readonly QmsAreaDto[];
    } finally {
      setLoading(null);
    }
  }, [api, loadActiveBookingForLocation]);

  const loadServices = useCallback(async (areaId: string) => {
    setSelectedAreaId(areaId);
    setSelectedServiceId('');
    setServices([]);
    if (selectedLocation === null) {
      return;
    }
    setLoading('services');
    setError(null);
    try {
      const loadedServices = await api.getServices(
        selectedLocation.id,
        areaId,
        requestController.current?.signal,
      );
      setServices(loadedServices.map(mapService));
    } catch (caught) {
      setError(mapApiError(caught, 'services'));
    } finally {
      setLoading(null);
    }
  }, [api, selectedLocation]);

  const loadQueue = useCallback(async (locationId: string, mode: RefreshMode = 'initial') => {
    if (!hasText(locationId)) {
      return;
    }
    clearAbortController(queueController);
    const controller = new AbortController();
    queueController.current = controller;
    const matchedLocation = locations.find((item) => item.id === locationId) ?? null;
    setSelectedLocation(matchedLocation);
    if (mode === 'initial') {
      setLoading('queue');
      setError(null);
      setQueueSyncMessage(null);
    }
    try {
      const result = await api.getQueueStatus(locationId, controller.signal);
      if (queueController.current !== controller) {
        return;
      }
      setQueueStatus(result);
      setQueueSyncMessage(null);
    } catch (caught) {
      if (controller.signal.aborted) {
        return;
      }
      const nextError = mapApiError(caught, 'queue');
      if (mode === 'background') {
        setQueueSyncMessage('Không đồng bộ được tình hình. Ứng dụng sẽ tự thử lại.');
      } else {
        setError(nextError);
      }
    } finally {
      if (queueController.current === controller) {
        queueController.current = null;
      }
      if (mode === 'initial') {
        setLoading((current) => (current === 'queue' ? null : current));
      }
    }
  }, [api, locations]);

  const loadHistory = useCallback(async (locationId: string, mode: RefreshMode = 'initial') => {
    if (!hasText(locationId)) {
      return;
    }
    clearAbortController(historyController);
    const controller = new AbortController();
    historyController.current = controller;
    const matchedLocation = locations.find((item) => item.id === locationId) ?? null;
    setSelectedLocation(matchedLocation);
    if (mode === 'initial') {
      setLoading('history');
      setError(null);
      setHistorySyncMessage(null);
    }
    try {
      const [current, history] = await Promise.all([
        api.getCurrentBooking(locationId, controller.signal),
        api.listBookingHistory(locationId, controller.signal),
      ]);
      if (historyController.current !== controller) {
        return;
      }
      setCurrentBooking(current);
      setBookingHistory(history);
      setHistorySyncMessage(null);
    } catch (caught) {
      if (controller.signal.aborted) {
        return;
      }
      const nextError = mapApiError(caught, 'history');
      if (mode === 'background') {
        setHistorySyncMessage('Không đồng bộ được phiếu đặt. Ứng dụng sẽ tự thử lại.');
      } else {
        setError(nextError);
      }
    } finally {
      if (historyController.current === controller) {
        historyController.current = null;
      }
      if (mode === 'initial') {
        setLoading((current) => (current === 'history' ? null : current));
      }
    }
  }, [api, locations]);

  const loadDocuments = useCallback(async (locationId: string) => {
    if (!hasText(locationId)) {
      return;
    }
    clearAbortController(documentsController);
    const controller = new AbortController();
    documentsController.current = controller;
    const matchedLocation = locations.find((item) => item.id === locationId) ?? null;
    setSelectedLocation(matchedLocation);
    setLoading('documents');
    setError(null);
    try {
      const result = await api.getLocationDocuments(locationId, controller.signal);
      if (documentsController.current !== controller) {
        return;
      }
      setLocationDocuments(result.map(mapLocationDocument));
    } catch (caught) {
      if (!controller.signal.aborted) {
        setError(mapApiError(caught, 'documents'));
      }
    } finally {
      if (documentsController.current === controller) {
        documentsController.current = null;
      }
      setLoading((current) => (current === 'documents' ? null : current));
    }
  }, [api, locations]);

  const loadNotifications = useCallback(async () => {
    clearAbortController(notificationsController);
    const controller = new AbortController();
    notificationsController.current = controller;
    try {
      const notifications = await api.getNotifications(controller.signal);
      if (notificationsController.current !== controller) {
        return;
      }
      console.debug('QMS notifications fetched', notifications.length);
      const unseen = notifications
        .reduce<QmsNotificationDto[]>((items, notification) => {
          if (seenNotificationIds.current.has(notification.notificationId)) {
            console.debug('QMS notification already dismissed', notification.notificationId);
            return items;
          }
          if (queuedNotificationIds.current.has(notification.notificationId)) {
            return items;
          }
          items.push(notification);
          return items;
        }, [])
        .sort((left, right) => {
          const priorityDelta = getNotificationPriority(left) - getNotificationPriority(right);
          if (priorityDelta !== 0) {
            return priorityDelta;
          }
          return left.createdAt.localeCompare(right.createdAt);
        });

      if (unseen.length === 0) {
        return;
      }

      unseen.forEach((notification) => {
        queuedNotificationIds.current.add(notification.notificationId);
        console.debug('QMS notification popup queued', notification.notificationId, notification.reason);
      });
      setPendingNotifications((current) => [...current, ...unseen]);
    } catch (caught) {
      if (!controller.signal.aborted) {
        console.warn('Notification sync skipped', caught);
      }
    } finally {
      if (notificationsController.current === controller) {
        notificationsController.current = null;
      }
    }
  }, [api]);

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
    if (toastQueue.length === 0) {
      return;
    }
    const timers = toastQueue.map((toast) =>
      window.setTimeout(() => {
        setToastQueue((current) => current.filter((item) => item.toastId !== toast.toastId));
        if (toast.sourceNotificationId !== undefined) {
          queuedNotificationIds.current.delete(toast.sourceNotificationId);
          seenNotificationIds.current.add(toast.sourceNotificationId);
          persistSeenNotificationIds(seenNotificationIds.current);
        }
      }, TOAST_AUTO_DISMISS_MS),
    );
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [toastQueue]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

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

  useAutoRefresh(screen === 'history' && selectedLocation !== null, BOOKING_POLL_INTERVAL_MS, () => {
    if (selectedLocation !== null) {
      void loadHistory(selectedLocation.id, 'background');
    }
  });

  useAutoRefresh(screen === 'queue' && selectedLocation !== null, QUEUE_POLL_INTERVAL_MS, () => {
    if (selectedLocation !== null) {
      void loadQueue(selectedLocation.id, 'background');
    }
  });

  useAutoRefresh(true, NOTIFICATION_POLL_INTERVAL_MS, () => {
    void loadNotifications();
  });

  const createBooking = useCallback(async () => {
    const validationMessage = getStrictBookingTimeValidationMessage(bookingDate, bookingTime);
    if (validationMessage !== null) {
      const suggestion = buildBookingSuggestionState(bookingDate, bookingTime);
      setBookingSuggestion(suggestion);
      if (suggestion === null) {
        setBookingToastMessage(validationMessage);
      }
      return;
    }
    if (bookingInFlight.current || selectedLocation === null || locationActiveBooking !== null || !hasText(selectedAreaId) || !hasText(selectedServiceId) || !hasText(fullName) || !hasText(bookingDate) || !hasText(bookingTime)) {
      return;
    }
    bookingInFlight.current = true;
    setLoading('booking');
    setError(null);
    setBookingToastMessage(null);
    setBookingSuggestion(null);
    try {
      const booking = await api.createBooking({
        locationId: selectedLocation.id,
        areaId: selectedAreaId,
        serviceId: selectedServiceId,
        fullName: fullName.trim(),
        bookingDate,
        bookingTime,
      }, requestController.current?.signal);
      setCurrentBooking(booking);
      setLocationActiveBooking(booking);
      setBookingHistory((current) => [booking, ...current.filter((item) => item.ticketId !== booking.ticketId)]);
      setToastQueue((current) => [
        ...current,
        {
          toastId: `booking-success-${booking.ticketId}`,
          title: 'Đặt số thành công',
          message: `Bạn đã đặt số ${booking.ticketNumber} thành công cho ${booking.serviceName}.`,
        },
      ].slice(-3));
      navigate('current-booking');
    } catch (caught) {
      setBookingToastMessage(mapApiError(caught, 'booking').message);
    } finally {
      bookingInFlight.current = false;
      setLoading(null);
    }
  }, [api, bookingDate, bookingTime, fullName, locationActiveBooking, navigate, selectedAreaId, selectedLocation, selectedServiceId]);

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
      const cancelled = await api.cancelTicket(currentBooking.ticketId, requestController.current?.signal);
      setCurrentBooking(cancelled);
      setBookingHistory((current) => [cancelled, ...current.filter((item) => item.ticketId !== cancelled.ticketId)]);
    } catch (caught) {
      setError(mapApiError(caught, 'booking-detail'));
    } finally {
      bookingInFlight.current = false;
      setLoading(null);
    }
  }, [api, currentBooking]);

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
      const cancelled = await api.cancelTicket(locationActiveBooking.ticketId, requestController.current?.signal);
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
  }, [api, currentBooking, locationActiveBooking]);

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
      void loadServices(selectedAreaId);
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
  }, [error, loadAreas, loadDocuments, loadHistory, loadLocations, loadQueue, loadServices, selectedAreaId, selectedLocation]);

  const runtimeMessage =
    runtimeState.phase === 'initializing'
      ? 'Đang khởi tạo...'
      : runtimeState.phase === 'ready' && runtimeState.runtime === 'browser-development'
        ? 'Chế độ phát triển trình duyệt'
      : runtimeState.phase === 'configuration-error'
          ? 'Cấu hình Zalo Mini App chưa đầy đủ'
          : null;
  const canShowNotificationDebugControls = runtimeState.phase === 'ready' && runtimeState.runtime === 'browser-development';
  const clearDismissedNotifications = useCallback(() => {
    clearSeenNotificationIds();
    seenNotificationIds.current = new Set();
    queuedNotificationIds.current = new Set();
    setActiveNotification(null);
    setPendingNotifications([]);
    setToastQueue([]);
    console.debug('QMS dismissed notification cache cleared');
    void loadNotifications();
  }, [loadNotifications]);

  return (
    <main className="app-shell">
      {runtimeMessage === null ? null : (
        <section className="runtime-strip" aria-label="Trạng thái runtime">
          {runtimeMessage}
        </section>
      )}
      {canShowNotificationDebugControls ? (
        <div className="runtime-actions">
          <button type="button" className="secondary-button runtime-action-button" onClick={() => void clearDismissedNotifications()}>
            Xóa popup đã xem
          </button>
        </div>
      ) : null}
      {error !== null && error.retryTarget !== 'areas' && error.retryTarget !== 'services' && error.retryTarget !== 'booking'
        ? <ErrorBanner error={error} onRetry={retry} />
        : null}
      {screen === 'home' ? (
        <HomeBannerV2
          onGoBooking={() => navigate('locations')}
          onGoHistory={() => {
            navigate('history');
            const locationId = currentBooking?.locationId ?? selectedLocation?.id ?? locations[0]?.id;
            const nextLocation = locationId === undefined ? null : locations.find((location) => location.id === locationId) ?? null;
            setSelectedLocation(nextLocation);
            if (locationId !== undefined) {
              void loadHistory(locationId, 'initial');
            }
          }}
          onGoQueue={() => {
            navigate('queue');
            setQueueSyncMessage(null);
            void Promise.all(locations.map(async (location) => api.getCurrentBooking(location.id, requestController.current?.signal)))
              .then((bookings) => {
                const active = (currentBooking !== null && ['WAITING', 'CALLED', 'SERVING'].includes(currentBooking.status) ? currentBooking : null) ?? bookings.find((booking) => booking !== null) ?? null;
                setCurrentBooking(active);
                const activeLocation = active === null ? null : locations.find((item) => item.id === active.locationId) ?? null;
                setSelectedLocation(activeLocation);
                if (activeLocation !== null) {
                  void loadQueue(activeLocation.id, 'initial');
                }
              })
              .catch((caught) => setError(mapApiError(caught, 'queue')));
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
            <button type="button" className="back-button" onClick={() => setScreen('home')} aria-label="Quay lại">←</button>
            <div>
              <p className="screen-title">Đặt số trực tuyến</p>
              <h1>Chọn đơn vị</h1>
              <p>Chọn địa điểm để tiếp tục</p>
            </div>
          </header>
          {loading === 'locations' ? <LoadingState label="Đang tải danh sách địa điểm..." /> : null}
          <LocationPicker locations={locations} onSelect={(location) => { void loadAreas(location).then(() => navigate('booking')); }} />
        </section>
      ) : null}
      {screen === 'booking' && selectedLocation !== null ? (
        <BookingScreen
          location={selectedLocation}
          areas={areas}
          services={services}
          activeBooking={locationActiveBooking}
          selectedAreaId={selectedAreaId}
          selectedServiceId={selectedServiceId}
          fullName={fullName}
          bookingDate={bookingDate}
          bookingTime={bookingTime}
          loadingArea={loading === 'areas'}
          loadingService={loading === 'services'}
          submitting={loading === 'booking'}
          cancellingBooking={loading === 'booking-detail'}
          areaError={error?.retryTarget === 'areas' ? error : null}
          serviceError={error?.retryTarget === 'services' ? error : null}
          bookingToastMessage={bookingToastMessage}
          onBack={() => setScreen('locations')}
          onSelectArea={(areaId) => void loadServices(areaId)}
          onSelectService={(serviceId) => setSelectedServiceId(serviceId)}
          onFullNameChange={setFullName}
          onBookingDateChange={handleBookingDateChange}
          onBookingTimeChange={handleBookingTimeChange}
          onCancelActiveBooking={() => void cancelLocationActiveBooking()}
          onDismissBookingToast={() => setBookingToastMessage(null)}
          onSubmit={() => void createBooking()}
          onRetry={retry}
        />
      ) : null}
      {screen === 'booking' && bookingSuggestion !== null ? (
        <BookingSuggestionModal
          suggestion={bookingSuggestion}
          onAccept={applyBookingSuggestion}
          onDismiss={() => setBookingSuggestion(null)}
        />
      ) : null}
      {screen === 'current-booking' && currentBooking !== null ? (
        <BookingDetailScreen
          booking={currentBooking}
          cancelling={loading === 'booking-detail'}
          onCancel={() => void cancelCurrentBooking()}
          onHome={() => navigate('home')}
        />
      ) : null}
      {screen === 'history' && selectedLocation !== null ? (
        <HistoryScreen
          currentBooking={currentBooking}
          history={bookingHistory}
          loading={loading === 'history'}
          syncMessage={historySyncMessage}
          onBack={() => setScreen('home')}
          onViewCurrent={() => navigate('current-booking')}
        />
      ) : null}
      {screen === 'queue' ? (
        <QueueScreen
          locations={locations}
          location={selectedLocation}
          queueStatus={queueStatus}
          currentTicketId={currentBooking?.ticketId ?? null}
          loading={loading === 'queue'}
          syncMessage={queueSyncMessage}
          onBack={() => setScreen('home')}
          onSelectLocation={(location) => void loadQueue(location.id, 'initial')}
        />
      ) : null}
      {screen === 'documents-locations' || screen === 'documents' ? (
        <DocumentsScreen
          locations={locations}
          location={screen === 'documents' ? selectedLocation : null}
          documents={locationDocuments}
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
