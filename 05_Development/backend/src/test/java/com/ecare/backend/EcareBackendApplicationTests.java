package com.ecare.backend;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * Starts the whole application, so it connects to the database in the ECARE_DB_* variables and runs Flyway.
 * It runs only when ECARE_DB_TESTS=true, so a plain "mvnw test" never changes the shared database.
 */
@SpringBootTest
@EnabledIfEnvironmentVariable(named = "ECARE_DB_TESTS", matches = "true")
class EcareBackendApplicationTests {

	@Test
	void contextLoads() {
	}

}
