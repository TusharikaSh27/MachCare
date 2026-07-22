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
  selector: 'app-engineer-layout',
  standalone: true,
  imports: [CommonModule, RouterModule, NavbarComponent, FooterComponent],
  templateUrl: './engineer-layout.component.html',
})
export class EngineerLayoutComponent implements OnInit {
  engineerName = '';
  isSidebarCollapsed = false;

  navItems: SidebarItem[] = [
    { name: 'My Tasks', path: '/engineer/tasks', icon: 'TK' },
    { name: 'Fault Analysis', path: '/engineer/analysis', icon: 'FA' },
    { name: 'History', path: '/engineer/history', icon: 'HI' },
    { name: 'Raise Request', path: '/engineer/raise-request', icon: 'RR' },
  ];

  topNavLinks = [
    { label: 'Dashboard', path: '/engineer/dashboard' },
    { label: 'Tasks', path: '/engineer/tasks' },
    { label: 'Fault Analysis', path: '/engineer/analysis' },
    { label: 'Raise Request', path: '/engineer/raise-request' },
  ];

  constructor(private router: Router) {}

  ngOnInit(): void {
    this.engineerName = localStorage.getItem('name') || 'Engineer';
    this.isSidebarCollapsed = window.innerWidth <= 1024;
  }

  get isDashboardRoute(): boolean {
    return this.router.url === '/engineer/dashboard';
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