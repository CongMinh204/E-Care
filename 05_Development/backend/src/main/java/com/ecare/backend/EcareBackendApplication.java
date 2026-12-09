package com.ecare.backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class EcareBackendApplication {

	public static void main(String[] args) {
		SpringApplication.run(EcareBackendApplication.class, args);
	}
	
}
