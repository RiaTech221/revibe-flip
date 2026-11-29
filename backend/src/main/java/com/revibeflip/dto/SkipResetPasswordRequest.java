package com.revibeflip.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class SkipResetPasswordRequest {
    @NotBlank(message = "Le numéro de téléphone est obligatoire")
    @Size(max = 30)
    private String phone;

    @NotBlank(message = "Le nouveau mot de passe est obligatoire")
    @Size(min = 8, max = 128, message = "Le mot de passe doit contenir au moins 8 caractères")
    private String newPassword;
}
