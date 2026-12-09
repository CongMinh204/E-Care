package com.ecare.backend.repository;

import com.ecare.backend.entity.User;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<User, Integer> {

    Optional<User> findByPhone(String phone);

    /** Email is unique in the database (UQ_User_email, ignoring upper/lower case). */
    Optional<User> findByEmailIgnoreCase(String email);
}
