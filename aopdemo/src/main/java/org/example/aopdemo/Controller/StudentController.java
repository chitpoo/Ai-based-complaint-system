package org.example.aopdemo.Controller;

import org.example.aopdemo.Service.StudentService;
import org.springframework.http.ResponseEntity;

public class StudentController {
    private StudentService studentService;
    public void setStudentService(StudentService studentService) {
        this.studentService = studentService;
    }
    public ResponseEntity<String> createStudent() {
        return ResponseEntity.ok(studentService.createStudent());
    }
}
