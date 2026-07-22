import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { AlertService } from '../../../core/services/alert-service';
import { RealtimeNotificationService } from '../../../core/services/realtime-notification.service';
import { ToastService } from '../../../shared/components/toast/toast.service';

@Component({
  selector: 'app-maintenance-alert',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink
  ],
  templateUrl: './maintenance-alert.component.html',
  styleUrls: ['./maintenance-alert.component.css']
})
export class MaintenanceAlertComponent implements OnInit, OnDestroy {

  alerts: any[] = [];
  filteredAlerts: any[] = [];
  loading = true;
  searchText = '';
  severityFilter = 'All';
  fromDate = '';
  toDate = '';

  private realtimeSubs = new Subscription();

  constructor(
    private alertService: AlertService,
    private realtimeService: RealtimeNotificationService,
    private toastService: ToastService,
  ) {}

  ngOnInit(): void {
    this.loadAlerts();
    this.listenForRealtimeMaintenanceUpdates();
  }

  ngOnDestroy(): void {
    this.realtimeSubs.unsubscribe();
  }

  loadAlerts(): void {
    this.loading = true;

    this.alertService.getAllAlerts().subscribe({
      next: (response: any) => {
        const data = response.data || [];

        this.alerts = this.sortAlerts(
          data.filter((alert: any) => this.isAssignableMaintenanceAlert(alert))
        );

        this.filterAlerts();
        this.loading = false;
      },
      error: (error) => {
        console.log(error);
        this.loading = false;
        this.toastService.error('Alerts unavailable', 'Maintenance alerts could not be loaded.');
      }
    });
  }

  filterAlerts(): void {
    const search = this.searchText.toLowerCase().trim();

    this.filteredAlerts = this.alerts.filter(alert => {
      const matchesSearch =
        !search ||
        `${alert.machineId || ''}`.toLowerCase().includes(search) ||
        `${alert.issueName || ''}`.toLowerCase().includes(search) ||
        `${alert.alertReason || ''}`.toLowerCase().includes(search);

      const matchesSeverity =
        this.severityFilter === 'All' || `${alert.severity || ''}` === this.severityFilter;

      return matchesSearch && matchesSeverity;
    });
  }

  autoAssign(alertId: number): void {
    this.alertService.autoAssign(alertId).subscribe({
      next: () => {
        this.removeAlertCard(alertId);
        this.toastService.success('Task assigned', 'Maintenance task assigned to the least loaded available engineer.');
      },
      error: (error) => {
        console.log(error);
        this.toastService.error('Assignment failed', error?.error?.message || 'Unable to assign this alert.');
      }
    });
  }

  private listenForRealtimeMaintenanceUpdates(): void {
    this.realtimeService.connect();

    this.realtimeSubs.add(
      this.realtimeService.onType<any>('MACHINE_ALERT_GENERATED').subscribe((event) => {
        const alert = event.data;

        if (!this.isAssignableMaintenanceAlert(alert)) {
          return;
        }

        this.alerts = this.sortAlerts([
          alert,
          ...this.alerts.filter((item) => Number(item.alertId) !== Number(alert.alertId)),
        ]);
        this.filterAlerts();

        this.toastService.warning(
          'New maintenance alert',
          `${alert.machineId || 'Machine'} has a High/Critical alert ready for auto assignment.`,
        );
      })
    );

    this.realtimeSubs.add(
      this.realtimeService.onType<any>('ALERT_ASSIGNED').subscribe((event) => {
        const alertId = event.data?.alert?.alertId || event.data?.alertId;
        if (alertId) {
          this.removeAlertCard(Number(alertId));
        } else {
          this.loadAlerts();
        }
      })
    );
  }

  private removeAlertCard(alertId: number): void {
    this.alerts = this.alerts.filter(alert => Number(alert.alertId) !== Number(alertId));
    this.filterAlerts();
  }

  private isAssignableMaintenanceAlert(alert: any): boolean {
    const severity = `${alert?.severity || ''}`.toLowerCase();

    return !!alert?.alertId
      && (alert.empId === null || alert.empId === undefined)
      && !!alert?.linkedAnalysisId
      && (severity === 'critical' || severity === 'high');
  }

  private sortAlerts(alerts: any[]): any[] {
    return [...alerts].sort((a, b) => {
      const priorityDiff = this.priorityRank(a) - this.priorityRank(b);
      if (priorityDiff) {
        return priorityDiff;
      }

      return this.timestampValue(b) - this.timestampValue(a);
    });
  }

  private priorityRank(alert: any): number {
    const rawPriority = `${alert?.priority || ''}`.replace('_', '').toUpperCase();
    if (rawPriority === '1' || rawPriority === 'P1') return 1;
    if (rawPriority === '2' || rawPriority === 'P2') return 2;

    const severity = `${alert?.severity || ''}`.toLowerCase();
    if (severity === 'critical') return 1;
    if (severity === 'high') return 2;

    return 3;
  }

  private timestampValue(alert: any): number {
    const raw = alert?.createdAtUtc || alert?.createdAt || alert?.timestamp;
    const value = raw ? Date.parse(raw) : 0;
    return Number.isNaN(value) ? 0 : value;
  }
}
