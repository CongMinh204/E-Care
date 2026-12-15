package com.ecare.backend.repository;

import com.ecare.backend.entity.FamilyMember;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FamilyMemberRepository extends JpaRepository<FamilyMember, Integer> {

    Optional<FamilyMember> findByUser_UserId(Integer userId);
}
