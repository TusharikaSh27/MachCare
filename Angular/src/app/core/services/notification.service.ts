import { Injectable, OnDestroy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  BehaviorSubject,
  Observable,
  Subscription,
  forkJoin,
  interval,
  of,
} from 'rxjs';
import { catchError, map, startWith, switchMap } from 'rxjs/operators';
import { API_BASE_URL } from '../constants/api.config';

export interface NotificationItem {
  id: string;
  message: string;
  timestamp: string;
  machineLabel: string;
  read: boolean;
  severity?: string;
  category?: string;
  timeAgo?: string;
  raisedAtLabel?: string;
}

const READ_STORAGE_KEY = 'machcare-notifications-read';
const LEGACY_TIMESTAMP_STORAGE_KEY = 'machcare-notifications-timestamps';

@Injectable({
  providedIn: 'root',
})
export class NotificationService implements OnDestroy {
  private notificationsSubject = new BehaviorSubject<NotificationItem[]>([]);
  notifications$ = this.notificationsSubject.asObservable();

  private unreadCountSubject = new BehaviorSubject<number>(0);
  unreadCount$ = this.unreadCountSubject.asObservable();

  private pollSub: Subscription | null = null;
  private timeRefreshSub: Subscription | null = null;

  constructor(private http: HttpClient) {
    // Old builds stored login-time timestamps here. Keeping that cache causes
    // old alerts to look newly raised after every login, so remove it always.
    localStorage.removeItem(LEGACY_TIMESTAMP_STORAGE_KEY);

    this.startPolling();
    this.startLiveClockRefresh();
  }

  ngOnDestroy(): void {
    this.pollSub?.unsubscribe();
    this.timeRefreshSub?.unsubscribe();
  }

  getNotifications(): Observable<NotificationItem[]> {
    return this.fetchNotifications();
  }

  markAsRead(id: string): void {
    const readIds = this.getReadIds();

    if (!readIds.has(id)) {
      readIds.add(id);
      this.persistReadIds(readIds);
    }

    this.applyReadState();
  }

  markAllRead(): void {
    const readIds = this.getReadIds();

    this.notificationsSubject.value.forEach((item) => readIds.add(item.id));

    this.persistReadIds(readIds);
    this.applyReadState();
  }

  private startPolling(): void {
    if (this.pollSub) {
      return;
    }

    this.pollSub = interval(30000)
      .pipe(
        startWith(0),
        switchMap(() => this.fetchNotifications()),
      )
      .subscribe();
  }

  private startLiveClockRefresh(): void {
    if (this.timeRefreshSub) {
      return;
    }

    this.timeRefreshSub = interval(1000)
      .pipe(startWith(0))
      .subscribe(() => {
        const refreshed = this.withLiveTime(this.notificationsSubject.value);
        this.notificationsSubject.next(refreshed);
      });
  }

  private fetchNotifications(): Observable<NotificationItem[]> {
    const token = localStorage.getItem('token');
    const roleId = Number(localStorage.getItem('roleId'));

    if (!token || ![1, 2, 3].includes(roleId)) {
      this.notificationsSubject.next([]);
      this.unreadCountSubject.next(0);
      return of([]);
    }

    const source$: Observable<any> =
      roleId === 1
        ? forkJoin({
            faults: this.http
              .get<any>(`${API_BASE_URL}/faultlogs`)
              .pipe(catchError(() => of([]))),
            alerts: this.http
              .get<any>(`${API_BASE_URL}/engineer/alerts`)
              .pipe(catchError(() => of([]))),
            analyses: this.http
              .get<any>(`${API_BASE_URL}/fault-analysis`)
              .pipe(catchError(() => of([]))),
          })
        : roleId === 2
          ? forkJoin({
              faults: this.http
                .get<any>(`${API_BASE_URL}/faultlogs`)
                .pipe(catchError(() => of([]))),
              pending: this.http
                .get<any>(`${API_BASE_URL}/engineer/faults/pending`)
                .pipe(catchError(() => of([]))),
              alerts: this.http
                .get<any>(`${API_BASE_URL}/engineer/alerts`)
                .pipe(catchError(() => of([]))),
              analyses: this.http
                .get<any>(`${API_BASE_URL}/fault-analysis`)
                .pipe(catchError(() => of([]))),
            })
          : forkJoin({
              faults: this.http
                .get<any>(`${API_BASE_URL}/faultlogs`)
                .pipe(catchError(() => of([]))),
            });

    return source$.pipe(
      map<any, NotificationItem[]>((response: any) =>
        this.buildRoleNotifications(response, roleId),
      ),
      map<NotificationItem[], NotificationItem[]>((items: NotificationItem[]) => {
        const finalItems = this.withLiveTime(
          this.sortLatestFirst(this.deduplicate(items)),
        ).slice(0, 12);

        this.notificationsSubject.next(finalItems);
        this.unreadCountSubject.next(
          finalItems.filter((item: NotificationItem) => !item.read).length,
        );

        return finalItems;
      }),
      catchError(() => {
        const currentItems = this.withLiveTime(
          this.sortLatestFirst(this.notificationsSubject.value),
        );

        this.unreadCountSubject.next(
          currentItems.filter((item) => !item.read).length,
        );

        return of(currentItems);
      }),
    );
  }

  private buildRoleNotifications(response: any, roleId: number): NotificationItem[] {
    const faults = this.unwrap(response.faults);
    const alerts = this.unwrap(response.alerts);
    const analyses = this.unwrap(response.analyses);
    const pending = this.unwrap(response.pending);

    const faultById = this.indexBy(faults, 'faultId');
    const analysisById = this.indexBy(analyses, 'analysisId');
    const alertFaultIds = new Set(
      alerts
        .map((alert) => this.toStringOrEmpty(alert?.linkedFaultId))
        .filter(Boolean),
    );

    if (roleId === 1) {
      return [
        ...this.buildAlertNotifications(alerts, faultById, analysisById),
        ...this.buildAnalysisNotifications(analyses, faultById),
        ...this.buildFaultNotifications(faults, 'admin-fault', alertFaultIds),
      ];
    }

    if (roleId === 2) {
      return [
        ...this.buildAlertNotifications(alerts, faultById, analysisById),
        ...this.buildAnalysisNotifications(analyses, faultById),
        ...this.buildPendingAnalysisNotifications(pending, faultById, alertFaultIds),
      ];
    }

    return [
      ...this.buildFaultNotifications(faults, 'operator-fault', new Set<string>()),
    ];
  }

  private buildFaultNotifications(
    faults: any[],
    idPrefix = 'fault',
    skipFaultIds: Set<string> = new Set<string>(),
  ): NotificationItem[] {
    const readIds = this.getReadIds();

    return faults
      .filter((fault) => {
        const faultId = this.toStringOrEmpty(fault?.faultId);
        return !faultId || !skipFaultIds.has(faultId);
      })
      .map((fault, index) => {
        const id = `${idPrefix}-${fault.faultId || fault.machineId || index}`;
        const machineLabel = fault.machineName || fault.machineId || 'Machine';
        const eventDate = this.parseFaultTimestamp(fault);
        const severity = this.toStringOrEmpty(fault.severity) || 'Info';
        const message = this.getRoleAwareFaultMessage(machineLabel, severity, fault);

        return this.createNotification({
          id,
          message,
          eventDate,
          machineLabel,
          severity,
          category: this.getNotificationCategory(severity),
          read: readIds.has(id),
        });
      });
  }

  private buildPendingAnalysisNotifications(
    faults: any[],
    faultById: Map<string, any>,
    skipFaultIds: Set<string>,
  ): NotificationItem[] {
    const readIds = this.getReadIds();

    return faults
      .filter((fault) => {
        const faultId = this.toStringOrEmpty(fault?.faultId);
        return !faultId || !skipFaultIds.has(faultId);
      })
      .map((fault, index) => {
        const faultId = this.toStringOrEmpty(fault?.faultId);
        const completeFault = faultById.get(faultId) || fault;
        const id = `pending-${faultId || index}`;
        const machineLabel = fault.machineId || completeFault?.machineId || 'Machine';
        const eventDate = this.parseFaultTimestamp(completeFault);

        return this.createNotification({
          id,
          message: `${fault.priorityLevel || 'P3'} analysis pending for ${machineLabel}`,
          eventDate,
          machineLabel,
          severity: fault.severity,
          category: 'Pending analysis',
          read: readIds.has(id),
        });
      });
  }

  private buildAnalysisNotifications(
    analyses: any[],
    faultById: Map<string, any>,
  ): NotificationItem[] {
    const readIds = this.getReadIds();

    return analyses.map((analysis, index) => {
      const id = `analysis-${analysis.analysisId || analysis.faultId || index}`;
      const faultId = this.toStringOrEmpty(analysis?.faultId);
      const relatedFault = faultById.get(faultId);
      const eventDate = this.parseAnalysisTimestamp(analysis) || this.parseFaultTimestamp(relatedFault);

      return this.createNotification({
        id,
        message: `Analysis completed for fault ${faultId || 'N/A'}`,
        eventDate,
        machineLabel: faultId || 'Fault',
        category: 'Analysis completion',
        read: readIds.has(id),
      });
    });
  }

  private buildAlertNotifications(
    alerts: any[],
    faultById: Map<string, any>,
    analysisById: Map<string, any>,
  ): NotificationItem[] {
    const readIds = this.getReadIds();

    return alerts.map((alert, index) => {
      const linkedFaultId = this.toStringOrEmpty(alert?.linkedFaultId);
      const linkedAnalysisId = this.toStringOrEmpty(alert?.linkedAnalysisId || alert?.analysisId);
      const relatedFault = linkedFaultId ? faultById.get(linkedFaultId) : undefined;
      const relatedAnalysis = linkedAnalysisId ? analysisById.get(linkedAnalysisId) : undefined;
      const id = `alert-${alert.alertId || linkedFaultId || linkedAnalysisId || alert.machineId || index}`;
      const machineLabel = alert.machineId || relatedFault?.machineId || 'Machine';
      const priority = alert.alertPriority || alert.severity || 'Alert';
      const eventDate =
        this.parseAlertTimestamp(alert) ||
        this.parseFaultTimestamp(relatedFault) ||
        this.parseAnalysisTimestamp(relatedAnalysis);

      return this.createNotification({
        id,
        message: `${priority} raised for ${machineLabel}${linkedFaultId ? ` (Fault ${linkedFaultId})` : ''}`,
        eventDate,
        machineLabel,
        severity: this.toStringOrEmpty(alert.alertPriority).includes('Critical')
          ? 'Critical'
          : this.toStringOrEmpty(alert.severity) || 'High',
        category: 'Machine alert',
        read: readIds.has(id),
      });
    });
  }

  private createNotification(input: {
    id: string;
    message: string;
    eventDate: Date | null;
    machineLabel: string;
    read: boolean;
    severity?: string;
    category?: string;
  }): NotificationItem {
    const timestamp = this.toIsoOrEmpty(input.eventDate);

    return {
      id: input.id,
      message: input.message,
      timestamp,
      machineLabel: input.machineLabel,
      severity: input.severity,
      category: input.category,
      read: input.read,
      timeAgo: this.getTimeAgo(timestamp),
      raisedAtLabel: this.formatRaisedAt(timestamp),
    };
  }

  private withLiveTime(items: NotificationItem[]): NotificationItem[] {
    return items.map((item) => ({
      ...item,
      timeAgo: this.getTimeAgo(item.timestamp),
      raisedAtLabel: this.formatRaisedAt(item.timestamp),
    }));
  }

  getTimeAgo(timestamp: string | null | undefined): string {
    const time = this.getTimestampMs(timestamp);

    if (!time) {
      return 'Time unavailable';
    }

    let diffSeconds = Math.floor((Date.now() - time) / 1000);

    // If the value is a few seconds ahead because of clock/network delay,
    // show zero instead of a negative count.
    if (diffSeconds < 0 && diffSeconds > -300) {
      diffSeconds = 0;
    }

    if (diffSeconds < 0) {
      return 'Future timestamp';
    }

    const days = Math.floor(diffSeconds / 86400);
    const hours = Math.floor((diffSeconds % 86400) / 3600);
    const minutes = Math.floor((diffSeconds % 3600) / 60);
    const seconds = diffSeconds % 60;

    const two = (value: number) => value.toString().padStart(2, '0');

    if (days > 0) {
      return `${days}d ${two(hours)}h ${two(minutes)}m ${two(seconds)}s ago`;
    }

    return `${two(hours)}h ${two(minutes)}m ${two(seconds)}s ago`;
  }

  formatRaisedAt(timestamp: string | null | undefined): string {
    const time = this.getTimestampMs(timestamp);

    if (!time) {
      return '';
    }

    return new Date(time).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  }

  private parseFaultTimestamp(fault: any): Date | null {
    if (!fault) {
      return null;
    }

    return (
      this.parseUtcTimestamp(fault.createdAtUtc) ||
      this.parseBackendTimestamp(fault.createdAt) ||
      this.parseUtcTimestamp(fault.reportedAtUtc) ||
      this.parseBackendTimestamp(fault.reportedAt) ||
      this.parseBackendTimestamp(fault.timestamp) ||
      this.parseLocalDateTime(fault.faultDate, fault.faultTime) ||
      this.parseLocalDateTime(fault.date, fault.time)
    );
  }

  private parseAlertTimestamp(alert: any): Date | null {
    if (!alert) {
      return null;
    }

    return (
      this.parseUtcTimestamp(alert.createdAtUtc) ||
      this.parseBackendTimestamp(alert.createdAt) ||
      this.parseUtcTimestamp(alert.alertCreatedAtUtc) ||
      this.parseBackendTimestamp(alert.alertCreatedAt) ||
      this.parseUtcTimestamp(alert.generatedAtUtc) ||
      this.parseBackendTimestamp(alert.generatedAt) ||
      this.parseBackendTimestamp(alert.timestamp) ||
      this.parseLocalDateTime(alert.alertDate, alert.alertTime)
    );
  }

  private parseAnalysisTimestamp(analysis: any): Date | null {
    if (!analysis) {
      return null;
    }

    return (
      this.parseUtcTimestamp(analysis.createdAtUtc) ||
      this.parseBackendTimestamp(analysis.createdAt) ||
      this.parseUtcTimestamp(analysis.analysisCreatedAtUtc) ||
      this.parseBackendTimestamp(analysis.analysisCreatedAt) ||
      this.parseUtcTimestamp(analysis.completedAtUtc) ||
      this.parseBackendTimestamp(analysis.completedAt) ||
      this.parseBackendTimestamp(analysis.timestamp) ||
      this.parseLocalDateTime(analysis.analysisDate, analysis.analysisTime)
    );
  }

  private parseUtcTimestamp(value: any): Date | null {
    if (!value) {
      return null;
    }

    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : value;
    }

    const text = String(value).trim();

    if (!text) {
      return null;
    }

    const normalized = this.hasTimezone(text) ? text : `${text}Z`;
    const parsed = new Date(normalized);

    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  private parseBackendTimestamp(value: any): Date | null {
    if (!value) {
      return null;
    }

    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : value;
    }

    const text = String(value).trim();

    if (!text) {
      return null;
    }

    const parsed = new Date(text);

    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  private parseLocalDateTime(dateValue: any, timeValue?: any): Date | null {
    if (!dateValue) {
      return null;
    }

    const dateText = String(dateValue).trim();
    const timeText = timeValue ? String(timeValue).trim() : '00:00:00';

    if (!dateText) {
      return null;
    }

    const normalizedTime = timeText.includes('.') ? timeText.split('.')[0] : timeText;
    const parsed = new Date(`${dateText}T${normalizedTime || '00:00:00'}`);

    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  private hasTimezone(text: string): boolean {
    return /Z$/i.test(text) || /[+-]\d{2}:?\d{2}$/.test(text);
  }

  private toIsoOrEmpty(date: Date | null): string {
    if (!date || Number.isNaN(date.getTime())) {
      return '';
    }

    return date.toISOString();
  }

  private getTimestampMs(timestamp: string | null | undefined): number {
    if (!timestamp) {
      return 0;
    }

    const time = new Date(timestamp).getTime();
    return Number.isNaN(time) ? 0 : time;
  }

  private sortLatestFirst(items: NotificationItem[]): NotificationItem[] {
    return [...items].sort(
      (a, b) => this.getTimestampMs(b.timestamp) - this.getTimestampMs(a.timestamp),
    );
  }

  private deduplicate(items: NotificationItem[]): NotificationItem[] {
    const result: NotificationItem[] = [];
    const seen = new Set<string>();

    for (const item of items) {
      if (!item?.id || seen.has(item.id)) {
        continue;
      }

      seen.add(item.id);
      result.push(item);
    }

    return result;
  }

  private unwrap(response: any): any[] {
    const data = response?.data || response || [];
    return Array.isArray(data) ? data : [];
  }

  private indexBy(items: any[], key: string): Map<string, any> {
    const map = new Map<string, any>();

    items.forEach((item) => {
      const value = this.toStringOrEmpty(item?.[key]);
      if (value) {
        map.set(value, item);
      }
    });

    return map;
  }

  private toStringOrEmpty(value: any): string {
    if (value === null || value === undefined) {
      return '';
    }

    return String(value);
  }

  private getRoleAwareFaultMessage(
    machineLabel: string,
    severity: string,
    fault: any,
  ): string {
    const roleId = Number(localStorage.getItem('roleId'));
    const normalizedSeverity = (severity || '').toLowerCase();
    const faultType = fault?.faultType || fault?.description || 'fault';

    if (normalizedSeverity === 'critical') {
      return `Critical fault raised on ${machineLabel}${fault?.faultId ? ` (Fault ${fault.faultId})` : ''}`;
    }

    if (roleId === 1) {
      return `${severity} fault logged on ${machineLabel}`;
    }

    if (roleId === 2) {
      return `Maintenance review needed for ${machineLabel}`;
    }

    if (roleId === 3) {
      return `Latest ${faultType} update for ${machineLabel}`;
    }

    return `New fault reported on ${machineLabel}`;
  }

  private getNotificationCategory(severity: string): string {
    switch ((severity || '').toLowerCase()) {
      case 'critical':
        return 'Critical alert';
      case 'high':
        return 'High priority';
      case 'medium':
        return 'Maintenance notice';
      default:
        return 'System update';
    }
  }

  private getReadIds(): Set<string> {
    const stored = localStorage.getItem(READ_STORAGE_KEY);

    if (!stored) {
      return new Set();
    }

    try {
      const parsed = JSON.parse(stored) as string[];
      return new Set(parsed || []);
    } catch {
      return new Set();
    }
  }

  private persistReadIds(readIds: Set<string>): void {
    localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(Array.from(readIds)));
  }

  private applyReadState(): void {
    const readIds = this.getReadIds();

    const updated = this.withLiveTime(
      this.sortLatestFirst(
        this.notificationsSubject.value.map((item) => ({
          ...item,
          read: readIds.has(item.id),
        })),
      ),
    );

    this.notificationsSubject.next(updated);
    this.unreadCountSubject.next(updated.filter((item) => !item.read).length);
  }
}