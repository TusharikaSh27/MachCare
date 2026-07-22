# MechCare - Intelligent Machine Monitoring System

MechCare is a full-stack Machine Monitoring and Maintenance Management System designed to help industries monitor machine health, manage maintenance schedules, track inventory, and provide role-based access for different users.

The application offers real-time insights into machine status, maintenance history, and inventory usage through an intuitive dashboard.

---

## 📌 Features

### Authentication & Role-Based Access
- Secure Login System
- Role-based authorization
- Protected APIs
- Session management

### Machine Management
- Add, Update and Delete Machines
- View Machine Details
- Track Machine Status
- Machine Health Monitoring

### Maintenance Management
- Schedule Preventive Maintenance
- Track Maintenance History
- Maintenance Alerts
- Service Logs

### Inventory Management
- Spare Parts Inventory
- Stock Tracking
- Inventory Updates
- Low Stock Notifications

### Dashboard
- Machine Overview
- Active Machines
- Maintenance Statistics
- Error Logs
- Health Reports

### Error Monitoring
- Machine Error Logs
- Error Tracking
- Maintenance Recommendations

---

# Tech Stack

## Backend
- Java
- Spring Boot
- Spring Data JPA
- Hibernate
- REST APIs

## Frontend
- Angular
- TypeScript
- HTML
- CSS

## Database
- MySQL

## Tools
- Postman
- Jenkins
- Git
- GitHub

---

# Project Structure

```
MechCare/
│
├── Angular/                 # Angular Frontend
│
├── machcare_backend/        # Spring Boot Backend
│
└── README.md
```

---

# ⚙ Prerequisites

Before running the project, install:

- Java 21+
- Maven
- Node.js
- Angular CLI
- MySQL
- Git

---

# 🛠 Backend Setup

### Clone Repository

```bash
git clone https://github.com/yourusername/MechCare.git
```

### Navigate

```bash
cd machcare_backend
```

### Configure Database

Create a MySQL database:

```sql
CREATE DATABASE auth_app_yt;
```

Update your datasource configuration:

```yaml
spring:
  datasource:
    url: jdbc:mysql://localhost:3306/auth_app_yt
    username: root
    password: your_password
```

### Run Backend

```bash
mvn spring-boot:run
```

Backend will start on:

```
http://localhost:8082
```

---

# 🌐 Frontend Setup

Navigate to Angular project

```bash
cd Angular
```

Install dependencies

```bash
npm install
```

Run

```bash
ng serve
```

Application will run at

```
http://localhost:4200
```

---

# 🔗 REST APIs

Some of the available APIs include:

- Authentication APIs
- Machine Management APIs
- Maintenance APIs
- Inventory APIs
- Dashboard APIs

---

# Application Modules

- Login
- Dashboard
- Machine Monitoring
- Inventory Management
- Maintenance Scheduler
- Error Logs
- Reports

---

# 📈 Future Enhancements

- Email Notifications
- SMS Alerts
- Predictive Maintenance using AI
- Real-time Sensor Integration
- Analytics Dashboard
- Docker Deployment
- Kubernetes Support

---

# Developed By
GitHub: https://github.com/TusharikaSh27


---
