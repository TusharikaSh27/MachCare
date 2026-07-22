package com.tcs.Machcare.controller;

import com.tcs.Machcare.dto.LoginRequest;
import com.tcs.Machcare.entity.Employee;
import com.tcs.Machcare.repository.EmployeeRepository;
import com.tcs.Machcare.service.AuditLogService;
import com.tcs.Machcare.service.AuthService;
import com.tcs.Machcare.util.Jwtutil;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    @Autowired
    private AuthService authService;

    @Autowired
    private Jwtutil jwtUtil;

    @Autowired
    private EmployeeRepository employeeRepository;

    @Autowired
    private AuditLogService auditLogService;

    // ==========================================
    // 1. PUBLIC LOGIN API
    // ==========================================
    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest request) {
        try {
            return authService.validateUser(request.getEmail(), request.getPassword())
                    .map((Employee user) -> {

                        // Availability is only applicable for Maintenance Engineers.
                        // Admin and Operator login will ignore this field.
                        if (request.getAvailabilityStatus() != null
                                && user.getRoleId() != null
                                && user.getRoleId() == 2) {

                            user.setAvailabilityStatus(request.getAvailabilityStatus());
                            employeeRepository.save(user);
                        }

                        String token = jwtUtil.generateToken(
                                user.getEmpId(),
                                user.getRoleId(),
                                user.getName()
                        );

                        auditLogService.logActivity(
                                user.getEmpId(),
                                user.getName(),
                                user.getEmail(),
                                user.getRoleId(),
                                "Login",
                                "SUCCESS",
                                "Login successful!"
                        );

                        Map<String, Object> response = new HashMap<>();
                        response.put("success", true);
                        response.put("token", token);
                        response.put("roleId", user.getRoleId());
                        response.put("name", user.getName());
                        response.put(
                                "isFirstLogin",
                                user.getIsFirstLogin() != null ? user.getIsFirstLogin() : false
                        );
                        response.put("message", "Login successful!");

                        return ResponseEntity.ok(response);
                    })
                    .orElseThrow(() -> new IllegalArgumentException("Invalid email or password"));

        } catch (IllegalArgumentException ex) {
            Employee existing = employeeRepository.findByEmail(request.getEmail()).orElse(null);

            auditLogService.logActivity(
                    existing != null ? existing.getEmpId() : null,
                    existing != null ? existing.getName() : request.getEmail(),
                    request.getEmail(),
                    existing != null ? existing.getRoleId() : null,
                    "Login",
                    "FAILED",
                    ex.getMessage()
            );

            Map<String, Object> response = new HashMap<>();
            response.put("success", false);
            response.put("message", ex.getMessage());

            return ResponseEntity.status(403).body(response);

        } catch (Exception e) {
            Employee existing = employeeRepository.findByEmail(request.getEmail()).orElse(null);

            auditLogService.logActivity(
                    existing != null ? existing.getEmpId() : null,
                    existing != null ? existing.getName() : request.getEmail(),
                    request.getEmail(),
                    existing != null ? existing.getRoleId() : null,
                    "Login",
                    "FAILED",
                    e.getMessage()
            );

            throw e;
        }
    }

    @GetMapping("/me")
    public ResponseEntity<?> getCurrentUser(@RequestHeader("Authorization") String token) {
        Long empId = jwtUtil.extractEmpId(token);

        Employee employee = employeeRepository.findById(empId)
                .orElseThrow(() -> new RuntimeException("Employee record missing"));

        Map<String, Object> response = new HashMap<>();
        response.put("empId", employee.getEmpId());
        response.put("name", employee.getName());
        response.put("email", employee.getEmail());
        response.put("roleId", employee.getRoleId());

        if (employee.getAvailabilityStatus() != null) {
            response.put("availabilityStatus", employee.getAvailabilityStatus());
        }

        return ResponseEntity.ok(response);
    }

    // ==========================================
    // 2. SETUP ACCOUNT API
    // ==========================================
    @PostMapping("/setup-account")
    public ResponseEntity<?> setupAccount(
            @RequestHeader("Authorization") String token,
            @RequestBody Map<String, String> setupData
    ) {
        try {
            Long empId = jwtUtil.extractEmpId(token);

            authService.setupFirstTimeAccount(
                    empId,
                    setupData.get("newPassword"),
                    setupData.get("q1"),
                    setupData.get("a1"),
                    setupData.get("q2"),
                    setupData.get("a2")
            );

            Employee employee = employeeRepository.findById(empId).orElse(null);

            auditLogService.logActivity(
                    empId,
                    employee != null ? employee.getName() : jwtUtil.extractName(token),
                    employee != null ? employee.getEmail() : null,
                    employee != null ? employee.getRoleId() : jwtUtil.extractRoleId(token),
                    "First-Time Password Setup",
                    "SUCCESS",
                    "Account successfully secured. Welcome to MachCare!"
            );

            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("message", "Account successfully secured. Welcome to MachCare!");

            return ResponseEntity.ok(response);

        } catch (Exception e) {
            Long empId = jwtUtil.extractEmpId(token);
            Employee employee = employeeRepository.findById(empId).orElse(null);

            auditLogService.logActivity(
                    empId,
                    employee != null ? employee.getName() : jwtUtil.extractName(token),
                    employee != null ? employee.getEmail() : null,
                    employee != null ? employee.getRoleId() : jwtUtil.extractRoleId(token),
                    "First-Time Password Setup",
                    "FAILED",
                    e.getMessage()
            );

            Map<String, Object> response = new HashMap<>();
            response.put("success", false);
            response.put("message", "Failed to setup account: " + e.getMessage());

            return ResponseEntity.status(400).body(response);
        }
    }

    // ==========================================
    // FORGOT PASSWORD APIs
    // ==========================================
    @GetMapping("/security-questions")
    public ResponseEntity<?> getSecurityQuestions(@RequestParam String email) {
        try {
            Map<String, String> questions = authService.getSecurityQuestions(email);

            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("data", questions);

            return ResponseEntity.ok(response);

        } catch (Exception e) {
            Map<String, Object> response = new HashMap<>();
            response.put("success", false);
            response.put("message", e.getMessage());

            return ResponseEntity.status(404).body(response);
        }
    }

    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(@RequestBody Map<String, String> payload) {
        try {
            authService.resetForgotPassword(
                    payload.get("email"),
                    payload.get("a1"),
                    payload.get("a2"),
                    payload.get("newPassword")
            );

            Employee employee = employeeRepository.findByEmail(payload.get("email")).orElse(null);

            auditLogService.logActivity(
                    employee != null ? employee.getEmpId() : null,
                    employee != null ? employee.getName() : payload.get("email"),
                    payload.get("email"),
                    employee != null ? employee.getRoleId() : null,
                    "Password Reset",
                    "SUCCESS",
                    "Password successfully reset!"
            );

            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("message", "Password successfully reset!");

            return ResponseEntity.ok(response);

        } catch (Exception e) {
            Employee employee = employeeRepository.findByEmail(payload.get("email")).orElse(null);

            auditLogService.logActivity(
                    employee != null ? employee.getEmpId() : null,
                    employee != null ? employee.getName() : payload.get("email"),
                    payload.get("email"),
                    employee != null ? employee.getRoleId() : null,
                    "Password Reset",
                    "FAILED",
                    e.getMessage()
            );

            Map<String, Object> response = new HashMap<>();
            response.put("success", false);
            response.put("message", e.getMessage());

            return ResponseEntity.status(400).body(response);
        }
    }
}