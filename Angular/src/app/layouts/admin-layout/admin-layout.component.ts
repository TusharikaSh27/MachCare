import { Component, HostListener, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { NavbarComponent } from '../../shared/components/navbar/navbar.component';
import { FooterComponent } from '../../shared/components/footer/footer.component';

interface SidebarItem {
  name: string;
  path: string;
  icon: string;
}

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [CommonModule, RouterModule, NavbarComponent, FooterComponent],
  templateUrl: './admin-layout.component.html',
})
export class AdminLayoutComponent implements OnInit {
  adminName = '';
  isSidebarCollapsed = false;

  navItems: SidebarItem[] = [
    { name: 'Activity Center', path: '/admin/activity-center', icon: 'AC' },
    { name: 'Error Log', path: '/admin/fault-logs', icon: 'EL' },
    { name: 'Fault Analysis', path: '/admin/fault-analysis', icon: 'FA' },
    { name: 'Maintenance', path: '/admin/maintenance', icon: 'MT' },
    { name: 'Inventory', path: '/admin/inventory', icon: 'IN' },
    { name: 'Employees', path: '/admin/employees', icon: 'EM' },
    { name: 'Machines', path: '/admin/machines', icon: 'MC' },
  ];

  topNavLinks = [
    { label: 'Dashboard', path: '/admin/dashboard' },
    { label: 'Activity Center', path: '/admin/activity-center' },
    { label: 'Fault Logs', path: '/admin/fault-logs' },
    { label: 'Analysis', path: '/admin/fault-analysis' },
  ];

  constructor(private router: Router) {}

  ngOnInit(): void {
    this.adminName = localStorage.getItem('name') || 'Admin';
    this.isSidebarCollapsed = window.innerWidth <= 1024;
  }

  get isDashboardRoute(): boolean {
    return this.router.url === '/admin/dashboard';
  }

  toggleSidebar(): void {
    this.isSidebarCollapsed = !this.isSidebarCollapsed;
  }

  closeSidebarOnMobile(): void {
    if (window.innerWidth <= 1024) {
      this.isSidebarCollapsed = true;
    }
  }

  @HostListener('window:resize')
  onResize(): void {
    if (window.innerWidth <= 1024) {
      this.isSidebarCollapsed = true;
    }
  }
}