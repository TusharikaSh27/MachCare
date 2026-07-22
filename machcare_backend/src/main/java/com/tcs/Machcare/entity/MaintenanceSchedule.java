package com.tcs.Machcare.entity;

import javax.persistence.*;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "maintenance_schedule", schema = "dev")
public class MaintenanceSchedule {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "schedule_id")
    private Long scheduleId;

    @Column(name = "alert_id")
    private Long alertId;

    @Column(name = "machine_id")
    private String machineId; 

    @Column(name = "schedule_date")
    private LocalDate scheduleDate;

    @Column(name = "emp_id")
    private Long empId;

    @Enumerated(EnumType.STRING)
    @Column(name = "status")
    private MaintenanceStatus status = MaintenanceStatus.Pending;

    @Column(name = "due_date")
    private LocalDateTime dueDate;

    @Column(name = "sla_hours")
    private Integer slaHours;

    @Transient
    private String machineHealthStatus;

    @Transient
    private String machineLifecycleStatus;

    @Transient
    private String machineWarrantyStatus;

    @Transient
    private Boolean overdue;

    @Transient
    private Long remainingMinutes;

    public MaintenanceSchedule() {}

    // Getters and Setters
    public Long getScheduleId() { return scheduleId; }
    public void setScheduleId(Long scheduleId) { this.scheduleId = scheduleId; }
    public Long getAlertId() { return alertId; }
    public void setAlertId(Long alertId) { this.alertId = alertId; }
    public String getMachineId() { return machineId; }
    public void setMachineId(String machineId) { this.machineId = machineId; }
    public LocalDate getScheduleDate() { return scheduleDate; }
    public void setScheduleDate(LocalDate scheduleDate) { this.scheduleDate = scheduleDate; }
    public Long getEmpId() { return empId; }
    public void setEmpId(Long empId) { this.empId = empId; }
    public MaintenanceStatus getStatus() { return status; }
    public void setStatus(MaintenanceStatus status) { this.status = status; }
    public LocalDateTime getDueDate() { return dueDate; }
    public void setDueDate(LocalDateTime dueDate) { this.dueDate = dueDate; }
    public Integer getSlaHours() { return slaHours; }
    public void setSlaHours(Integer slaHours) { this.slaHours = slaHours; }

    public Boolean getOverdue() {
        if (overdue != null) {
            return overdue;
        }
        return dueDate != null
                && status != MaintenanceStatus.Completed
                && LocalDateTime.now().isAfter(dueDate);
    }
    public void setOverdue(Boolean overdue) { this.overdue = overdue; }

    public Long getRemainingMinutes() {
        if (remainingMinutes != null) {
            return remainingMinutes;
        }
        if (dueDate == null || status == MaintenanceStatus.Completed) {
            return null;
        }
        return Duration.between(LocalDateTime.now(), dueDate).toMinutes();
    }
    public void setRemainingMinutes(Long remainingMinutes) { this.remainingMinutes = remainingMinutes; }

    public String getMachineHealthStatus() { return machineHealthStatus; }
    public void setMachineHealthStatus(String machineHealthStatus) { this.machineHealthStatus = machineHealthStatus; }

    public String getMachineLifecycleStatus() { return machineLifecycleStatus; }
    public void setMachineLifecycleStatus(String machineLifecycleStatus) { this.machineLifecycleStatus = machineLifecycleStatus; }

    public String getMachineWarrantyStatus() { return machineWarrantyStatus; }
    public void setMachineWarrantyStatus(String machineWarrantyStatus) { this.machineWarrantyStatus = machineWarrantyStatus; }
}