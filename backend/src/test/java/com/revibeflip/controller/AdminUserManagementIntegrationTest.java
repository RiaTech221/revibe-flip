package com.revibeflip.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revibeflip.dto.AdminCreateUserRequest;
import com.revibeflip.dto.AdminUpdateUserRequest;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.AdminPermission;
import com.revibeflip.entity.enums.Role;
import com.revibeflip.repository.UserRepository;
import com.revibeflip.security.JwtUtil;
import com.revibeflip.support.TestPhoneGenerator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class AdminUserManagementIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtil jwtUtil;

    private String adminToken;
    private String collabToken;

    @BeforeEach
    void setUp() {
        User admin = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22177"))
                .firstName("Admin")
                .lastName("Crud")
                .password(passwordEncoder.encode("Admin1234!"))
                .role(Role.ROLE_ADMIN)
                .isVerified(true)
                .isSuspended(false)
                .build());
        adminToken = jwtUtil.generateToken(admin, admin.getId(), admin.getRole().name(), admin.getFullName());

        User collab = userRepository.save(User.builder()
                .phone(TestPhoneGenerator.nextPhone("+22178"))
                .firstName("Collab")
                .lastName("Users")
                .password(passwordEncoder.encode("Collab123!"))
                .role(Role.ROLE_COLLABORATOR)
                .adminPermissions(Set.of(AdminPermission.USERS))
                .isVerified(true)
                .isSuspended(false)
                .build());
        collabToken = jwtUtil.generateToken(collab, collab.getId(), collab.getRole().name(), collab.getFullName());
    }

    @Test
    @DisplayName("Admin CRUD membre : création, modification et suppression réussies")
    void adminCanCreateUpdateAndDeleteMember() throws Exception {
        String phone = TestPhoneGenerator.nextPhone("+22176");
        AdminCreateUserRequest createReq = AdminCreateUserRequest.builder()
                .firstName("Mariama")
                .lastName("Ba")
                .phone(phone)
                .email("mariama.crud@revibeflip.com")
                .password("Passer123!")
                .role(Role.ROLE_USER)
                .city("Thiès")
                .address("Quartier Escale")
                .build();

        String createResponse = mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.firstName").value("Mariama"))
                .andExpect(jsonPath("$.data.city").value("Thiès"))
                .andReturn()
                .getResponse()
                .getContentAsString();

        Long createdId = objectMapper.readTree(createResponse).get("data").get("id").asLong();

        AdminUpdateUserRequest updateReq = AdminUpdateUserRequest.builder()
                .firstName("Mariama")
                .lastName("Diop")
                .phone(phone)
                .email("mariama.diop@revibeflip.com")
                .role(Role.ROLE_USER)
                .city("Dakar")
                .address("Mermoz")
                .build();

        mockMvc.perform(put("/api/admin/users/" + createdId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updateReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.lastName").value("Diop"))
                .andExpect(jsonPath("$.data.city").value("Dakar"));

        mockMvc.perform(delete("/api/admin/users/" + createdId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        assertThat(userRepository.findById(createdId)).isEmpty();
    }

    @Test
    @DisplayName("Sécurité : un collaborateur ne peut pas créer ou supprimer un membre (403 Forbidden)")
    void collaboratorCannotCreateOrDeleteMember() throws Exception {
        AdminCreateUserRequest createReq = AdminCreateUserRequest.builder()
                .firstName("Test")
                .lastName("Interdit")
                .phone(TestPhoneGenerator.nextPhone("+22170"))
                .password("Passer123!")
                .build();

        mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + collabToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createReq)))
                .andExpect(status().isForbidden());
    }
}
