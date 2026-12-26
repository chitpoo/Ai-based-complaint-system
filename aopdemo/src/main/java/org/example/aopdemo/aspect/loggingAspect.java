package org.example.aopdemo.aspect;

import org.aspectj.lang.annotation.Before;
import org.springframework.stereotype.Component;
import org.aspectj.lang.annotation.Aspect;

@Component
@Aspect
public class loggingAspect {
    @Before("execution(String org.example.aopdemo.Service.StudentService.createStudent())")
    public void loggingbefore(){
        System.out.println("loggingbefore");
    }
}
