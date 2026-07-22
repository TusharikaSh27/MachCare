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
  selector: 'app-operator-layout',
  standalone: true,
  imports: [CommonModule, RouterModule, NavbarComponent, FooterComponent],
  templateUrl: './operator-layout.component.html',
})
export class OperatorLayoutComponent implements OnInit {
  operatorName = '';
  isSidebarCollapsed = false;

  navItems: SidebarItem[] = [
    { name: 'Error Log', path: '/operator/machines', icon: 'EL' },
    { name: 'Add Fault', path: '/operator/log-error', icon: 'AF' },
  ];

  topNavLinks = [
    { label: 'Dashboard', path: '/operator/dashboard' },
    { label: 'Error Log', path: '/operator/machines' },
    { label: 'Add Fault', path: '/operator/log-error' },
  ];

  constructor(private router: Router) {}

  ngOnInit(): void {
    this.operatorName = localStorage.getItem('name') || 'Operator';
    this.isSidebarCollapsed = window.innerWidth <= 1024;
  }

  get isDashboardRoute(): boolean {
    return this.router.url === '/operator/dashboard';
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