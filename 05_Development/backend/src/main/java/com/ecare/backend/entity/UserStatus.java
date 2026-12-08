package com.ecare.backend.entity;

/** Account status (column User.status, CK_User_status). A locked account cannot log in. */
public enum UserStatus {
    Active,
    Locked
}
