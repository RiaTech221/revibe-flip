package com.revibeflip.schema;

import jakarta.persistence.Entity;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.flywaydb.core.api.MigrationInfo;
import org.flywaydb.core.api.MigrationState;
import org.flywaydb.core.api.output.MigrateResult;
import org.hibernate.boot.Metadata;
import org.hibernate.boot.MetadataSources;
import org.hibernate.boot.model.naming.CamelCaseToUnderscoresNamingStrategy;
import org.hibernate.boot.registry.StandardServiceRegistry;
import org.hibernate.boot.registry.StandardServiceRegistryBuilder;
import org.hibernate.cfg.AvailableSettings;
import org.hibernate.dialect.MySQLDialect;
import org.hibernate.mapping.Column;
import org.hibernate.mapping.Table;
import org.hibernate.tool.schema.spi.SchemaManagementToolCoordinator;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AnnotationTypeFilter;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Suite de validation complète des migrations Flyway (V1, V1_5, V2..V13) pour MySQL 8.0 :
 * 1. Couverture complète des 37 entités JPA / 39 tables physiques et > 200 colonnes (Hibernate 6 MySQLDialect).
 * 2. Absence de doublons de versions, compatibilité syntaxique MySQL 8.0, non-destructivité et ordre topologique des FK.
 * 3. Validation Hibernate ddl-auto=validate sur MySQL 8.0 réel (si propriété système revibeflip.test.mysql.baseUrl fournie) :
 *    - Scénario A : base MySQL 8.0 totalement vide.
 *    - Scénario B : reproduction exacte de l'état VPS (V1 appliquée + données ledger_entries + V2 en échec -> repair -> migrate).
 */
class FlywayMigrationsValidationTest {

    private static final Path MIGRATION_DIR = Path.of("src/main/resources/db/migration");

    private List<Path> listMigrationFilesSorted() throws Exception {
        try (Stream<Path> stream = Files.list(MIGRATION_DIR)) {
            return stream
                    .filter(p -> p.getFileName().toString().endsWith(".sql"))
                    .sorted(Comparator.comparing(p -> parseVersion(p.getFileName().toString())))
                    .toList();
        }
    }

    private double parseVersion(String filename) {
        Matcher m = Pattern.compile("^V([0-9_]+)__").matcher(filename);
        if (!m.find()) {
            throw new IllegalArgumentException("Nom de migration Flyway invalide : " + filename);
        }
        return Double.parseDouble(m.group(1).replace('_', '.'));
    }

    private List<Class<?>> scanAllJpaEntities() throws Exception {
        ClassPathScanningCandidateComponentProvider scanner =
                new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Entity.class));
        List<Class<?>> entities = new ArrayList<>();
        for (BeanDefinition bd : scanner.findCandidateComponents("com.revibeflip")) {
            entities.add(Class.forName(bd.getBeanClassName()));
        }
        entities.sort(Comparator.comparing(Class::getSimpleName));
        return entities;
    }

    private Metadata buildHibernateMetadata(List<Class<?>> entities, Map<String, Object> settings) {
        StandardServiceRegistry registry = new StandardServiceRegistryBuilder()
                .applySettings(settings)
                .build();
        MetadataSources sources = new MetadataSources(registry);
        entities.forEach(sources::addAnnotatedClass);
        return sources.buildMetadata();
    }

    private Map<String, Set<String>> parseTablesAndColumnsFromSql(String sql) {
        Map<String, Set<String>> tables = new LinkedHashMap<>();

        Pattern createPattern = Pattern.compile(
                "CREATE\\s+TABLE\\s+IF\\s+NOT\\s+EXISTS\\s+`?([a-zA-Z0-9_]+)`?\\s*\\((.*?)\\)\\s*(?:ENGINE=|;)",
                Pattern.CASE_INSENSITIVE | Pattern.DOTALL
        );
        Matcher m = createPattern.matcher(sql);
        while (m.find()) {
            String tableName = m.group(1).toLowerCase(Locale.ROOT);
            String body = m.group(2);
            Set<String> cols = tables.computeIfAbsent(tableName, k -> new LinkedHashSet<>());
            for (String rawLine : body.split("\\r?\\n")) {
                String line = rawLine.trim();
                if (line.isEmpty() || line.startsWith("--")) continue;
                String upper = line.toUpperCase(Locale.ROOT);
                if (upper.startsWith("CONSTRAINT ") || upper.startsWith("PRIMARY KEY")
                        || upper.startsWith("UNIQUE ") || upper.startsWith("INDEX ")
                        || upper.startsWith("KEY ") || upper.startsWith("FOREIGN KEY")) {
                    continue;
                }
                Matcher colMatcher = Pattern.compile("^`?([a-zA-Z0-9_]+)`?\\s+").matcher(line);
                if (colMatcher.find()) {
                    cols.add(colMatcher.group(1).toLowerCase(Locale.ROOT));
                }
            }
        }

        Pattern alterAddCol = Pattern.compile(
                "ALTER\\s+TABLE\\s+`?([a-zA-Z0-9_]+)`?\\s+ADD\\s+COLUMN\\s+`?([a-zA-Z0-9_]+)`?",
                Pattern.CASE_INSENSITIVE
        );
        Matcher am = alterAddCol.matcher(sql);
        while (am.find()) {
            String tableName = am.group(1).toLowerCase(Locale.ROOT);
            String colName = am.group(2).toLowerCase(Locale.ROOT);
            tables.computeIfAbsent(tableName, k -> new LinkedHashSet<>()).add(colName);
        }

        return tables;
    }

    @Test
    @DisplayName("1. Chaîne complète V1..V19 : aucun doublon de version et 100 % des tables & colonnes JPA couvertes")
    void allHibernateEntitiesTablesAndColumnsExistAcrossFullMigrationChain() throws Exception {
        List<Path> migrations = listMigrationFilesSorted();
        assertThat(migrations).hasSize(20);

        // Vérifier l'unicité stricte des numéros de version Flyway
        Set<String> seenVersions = new LinkedHashSet<>();
        for (Path p : migrations) {
            Matcher m = Pattern.compile("^V([0-9_]+)__").matcher(p.getFileName().toString());
            assertThat(m.find()).isTrue();
            String normalizedVersion = m.group(1).replace('_', '.');
            assertThat(seenVersions.add(normalizedVersion))
                    .as("Doublon de version Flyway détecté : %s (%s)", normalizedVersion, p.getFileName())
                    .isTrue();
        }
        assertThat(seenVersions).containsExactly(
                "1", "1.5", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19"
        );

        // Comparer avec les métadonnées Hibernate 6 MySQLDialect
        List<Class<?>> entities = scanAllJpaEntities();
        assertThat(entities).hasSize(46);

        Map<String, Object> settings = new HashMap<>();
        settings.put(AvailableSettings.DIALECT, MySQLDialect.class.getName());
        settings.put(AvailableSettings.PHYSICAL_NAMING_STRATEGY, CamelCaseToUnderscoresNamingStrategy.class.getName());
        Metadata metadata = buildHibernateMetadata(entities, settings);

        StringBuilder allSql = new StringBuilder();
        for (Path p : migrations) {
            allSql.append("\n").append(Files.readString(p, StandardCharsets.UTF_8));
        }
        Map<String, Set<String>> sqlTables = parseTablesAndColumnsFromSql(allSql.toString());

        List<String> missingItems = new ArrayList<>();
        int checkedTables = 0;
        int checkedColumns = 0;

        for (Table table : metadata.collectTableMappings()) {
            checkedTables++;
            String tableName = table.getName().toLowerCase(Locale.ROOT);
            Set<String> colsInSql = sqlTables.get(tableName);
            if (colsInSql == null) {
                missingItems.add("TABLE MANQUANTE : " + tableName);
                continue;
            }
            for (Column col : table.getColumns()) {
                checkedColumns++;
                String colName = col.getName().toLowerCase(Locale.ROOT);
                if (!colsInSql.contains(colName)) {
                    missingItems.add("COLONNE MANQUANTE : " + tableName + "." + colName);
                }
            }
        }

        assertThat(checkedTables).isEqualTo(48);
        assertThat(checkedColumns).isGreaterThan(200);
        assertThat(missingItems).as("Tables ou colonnes JPA manquantes dans V1..V19").isEmpty();
    }

    @Test
    @DisplayName("2. Toutes les migrations V1..V13 sont compatibles MySQL 8.0, non destructives et respectent l'ordre FK")
    void allMigrationsAreMySql8CompatibleNonDestructiveAndFkOrdered() throws Exception {
        List<Path> migrations = listMigrationFilesSorted();
        Set<String> createdSoFar = new HashSet<>();

        Pattern createPattern = Pattern.compile(
                "CREATE\\s+TABLE\\s+IF\\s+NOT\\s+EXISTS\\s+`?([a-zA-Z0-9_]+)`?\\s*\\((.*?)\\)\\s*(?:ENGINE=|;)",
                Pattern.CASE_INSENSITIVE | Pattern.DOTALL
        );
        Pattern refPattern = Pattern.compile("REFERENCES\\s+`?([a-zA-Z0-9_]+)`?\\s*\\(", Pattern.CASE_INSENSITIVE);

        for (Path migration : migrations) {
            String content = Files.readString(migration, StandardCharsets.UTF_8);
            String noComments = content.replaceAll("(?m)^\\s*--.*$", "");
            String upper = noComments.toUpperCase(Locale.ROOT);

            // Aucune syntaxe MariaDB incompatible MySQL 8.0, aucun DDL destructif
            assertThat(upper)
                    .as("Syntaxe ADD COLUMN IF NOT EXISTS interdite en MySQL 8.0 dans %s", migration.getFileName())
                    .doesNotContain("ADD COLUMN IF NOT EXISTS");
            assertThat(upper).doesNotContain("DROP TABLE");
            assertThat(upper).doesNotContain("DROP COLUMN");
            assertThat(upper).doesNotContain("TRUNCATE TABLE");
            assertThat(upper).doesNotContain("DELETE FROM");

            // Équilibre PREPARE / EXECUTE / DEALLOCATE PREPARE
            int prepareCount = countMatches(upper, "PREPARE STMT FROM @SQL;");
            int executeCount = countMatches(upper, "EXECUTE STMT;");
            int deallocateCount = countMatches(upper, "DEALLOCATE PREPARE STMT;");
            assertThat(executeCount).as("EXECUTE déséquilibré dans %s", migration.getFileName()).isEqualTo(prepareCount);
            assertThat(deallocateCount).as("DEALLOCATE déséquilibré dans %s", migration.getFileName()).isEqualTo(prepareCount);

            // Ordre topologique des FK à travers toute la chaîne V1 -> V1_5 -> V2 -> ... -> V13
            Matcher m = createPattern.matcher(content);
            while (m.find()) {
                String currentTable = m.group(1).toLowerCase(Locale.ROOT);
                String body = m.group(2);
                Matcher rm = refPattern.matcher(body);
                while (rm.find()) {
                    String referenced = rm.group(1).toLowerCase(Locale.ROOT);
                    assertThat(createdSoFar)
                            .as("Dans %s, la table '%s' référence '%s' avant sa création !",
                                    migration.getFileName(), currentTable, referenced)
                            .contains(referenced);
                }
                createdSoFar.add(currentTable);
            }
        }
        assertThat(createdSoFar).hasSize(48);
    }

    @Test
    @DisplayName("3A. [MySQL 8.0 réel] Scénario A : Base totalement vide -> Flyway V1..V19 + Hibernate ddl-auto=validate")
    void realMySql8ScenarioAEmptyDatabase() throws Exception {
        String baseUrl = System.getProperty("revibeflip.test.mysql.baseUrl");
        Assumptions.assumeTrue(baseUrl != null && !baseUrl.isBlank(),
                "Test MySQL 8.0 réel ignoré (définir -Drevibeflip.test.mysql.baseUrl=jdbc:mysql://127.0.0.1:33307)");
        String user = System.getProperty("revibeflip.test.mysql.user", "root");
        String password = System.getProperty("revibeflip.test.mysql.password", "");

        String dbName = "revibeflip_scenario_a_empty";
        recreateTempDatabase(baseUrl, user, password, dbName);
        String jdbcUrl = baseUrl + "/" + dbName + "?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC";

        // 1. Exécuter toute la chaîne Flyway sur base vide
        Flyway flyway = Flyway.configure()
                .dataSource(jdbcUrl, user, password)
                .locations("classpath:db/migration")
                .baselineOnMigrate(true)
                .load();

        MigrateResult result = flyway.migrate();
        assertThat(result.success).isTrue();
        assertThat(result.migrationsExecuted).isEqualTo(20);

        List<String> appliedVersions = Arrays.stream(flyway.info().all())
                .peek(info -> assertThat(info.getState()).isEqualTo(MigrationState.SUCCESS))
                .map(info -> info.getVersion().getVersion())
                .toList();
        assertThat(appliedVersions).containsExactly(
                "1", "1.5", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19"
        );

        // 2. Validation Flyway (checksums + historique) + ré-exécution idempotente
        flyway.validate();
        assertThat(flyway.migrate().migrationsExecuted).isZero();

        // 3. Vérifier les 39 tables JPA + absence de doublons de contraintes UNIQUE
        verifyJpaTablesAndNoDuplicateConstraints(jdbcUrl, user, password);

        // 4. Exécuter le véritable Hibernate 6 ddl-auto=validate contre MySQL 8.0
        runRealHibernateValidateOnMySql(jdbcUrl, user, password);
    }

    @Test
    @DisplayName("3B. [MySQL 8.0 réel] Scénario B : État exact du VPS (V1 OK + données + V2 en échec) -> repair -> V1.5..V15 + Hibernate validate")
    void realMySql8ScenarioBExactVpsState() throws Exception {
        String baseUrl = System.getProperty("revibeflip.test.mysql.baseUrl");
        Assumptions.assumeTrue(baseUrl != null && !baseUrl.isBlank(),
                "Test MySQL 8.0 réel ignoré (définir -Drevibeflip.test.mysql.baseUrl=jdbc:mysql://127.0.0.1:33307)");
        String user = System.getProperty("revibeflip.test.mysql.user", "root");
        String password = System.getProperty("revibeflip.test.mysql.password", "");

        String dbName = "revibeflip_scenario_b_vps";
        recreateTempDatabase(baseUrl, user, password, dbName);
        String jdbcUrl = baseUrl + "/" + dbName + "?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC";

        // Étape 1 : Reproduire l'état exact du VPS :
        // a) Exécuter V1 uniquement (avec le vrai fichier V1__baseline_schema.sql)
        Flyway v1OnlyFlyway = Flyway.configure()
                .dataSource(jdbcUrl, user, password)
                .locations("classpath:db/migration")
                .target("1")
                .baselineOnMigrate(true)
                .load();
        MigrateResult v1Result = v1OnlyFlyway.migrate();
        assertThat(v1Result.migrationsExecuted).isEqualTo(1);

        Integer originalV1Checksum = v1OnlyFlyway.info().all()[0].getChecksum();
        assertThat(originalV1Checksum).isNotNull();

        // b) Insérer une donnée préexistante dans ledger_entries pour prouver zéro perte de données + backfill
        try (Connection conn = DriverManager.getConnection(jdbcUrl, user, password);
             Statement st = conn.createStatement()) {
            st.execute("""
                    INSERT INTO ledger_entries
                        (order_id, order_number, entry_type, amount, currency, paytech_reference, description, created_at)
                    VALUES
                        (101, 'CMD-VPS-2026-0001', 'ESCROW_HOLD', 15000.00, 'XOF', 'PT_VPS_EXISTING_001', 'Donnée existante VPS', NOW(6))
                    """);

            // c) Reproduire l'enregistrement V2 en échec dans flyway_schema_history (exactement comme sur le VPS)
            st.execute("""
                    INSERT INTO flyway_schema_history
                        (installed_rank, version, description, type, script, checksum, installed_by, execution_time, success)
                    VALUES
                        (2, '2', 'sec03 payout and ledger unique constraints', 'SQL',
                         'V2__sec03_payout_and_ledger_unique_constraints.sql', -123456789, 'root', 12, 0)
                    """);
        }

        // Étape 2 : Vérifier qu'avant réparation, Flyway détecte bien V2 en échec (comme sur le VPS)
        Flyway fullFlyway = Flyway.configure()
                .dataSource(jdbcUrl, user, password)
                .locations("classpath:db/migration")
                .baselineOnMigrate(true)
                .load();
        assertThatThrownBy(fullFlyway::migrate)
                .isInstanceOf(FlywayException.class)
                .hasMessageContaining("failed migration to version 2");

        // Étape 3 : Réparer l'historique (supprime uniquement l'entrée V2 success=0, conserve V1 et toutes les données)
        fullFlyway.repair();

        // Vérifier que V1 est intacte avec exactement le même checksum
        MigrationInfo[] afterRepair = fullFlyway.info().applied();
        assertThat(afterRepair).hasSize(1);
        assertThat(afterRepair[0].getVersion().getVersion()).isEqualTo("1");
        assertThat(afterRepair[0].getChecksum()).isEqualTo(originalV1Checksum);
        assertThat(afterRepair[0].getState()).isEqualTo(MigrationState.SUCCESS);

        // Étape 4 : Lancer la migration complète V1.5 -> V2 -> ... -> V16
        MigrateResult migrateResult = fullFlyway.migrate();
        assertThat(migrateResult.success).isTrue();
        assertThat(migrateResult.migrationsExecuted).isEqualTo(19); // V1 déjà appliquée, V1.5 + V2..V19 = 19

        List<String> appliedVersions = Arrays.stream(fullFlyway.info().all())
                .peek(info -> assertThat(info.getState()).isEqualTo(MigrationState.SUCCESS))
                .map(info -> info.getVersion().getVersion())
                .toList();
        assertThat(appliedVersions).containsExactly(
                "1", "1.5", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19"
        );

        // Vérifier que V1 n'a subi aucune erreur de checksum
        fullFlyway.validate();
        assertThat(fullFlyway.migrate().migrationsExecuted).isZero();

        // Étape 5 : Vérifier que la donnée préexistante dans ledger_entries est préservée ET backfillée
        try (Connection conn = DriverManager.getConnection(jdbcUrl, user, password);
             PreparedStatement ps = conn.prepareStatement(
                     "SELECT order_number, payment_reference, paytech_reference, amount FROM ledger_entries WHERE order_id = 101"
             );
             ResultSet rs = ps.executeQuery()) {
            assertThat(rs.next()).isTrue();
            assertThat(rs.getString("order_number")).isEqualTo("CMD-VPS-2026-0001");
            assertThat(rs.getString("payment_reference")).isEqualTo("PT_VPS_EXISTING_001");
            assertThat(rs.getString("paytech_reference")).isEqualTo("PT_VPS_EXISTING_001");
            assertThat(rs.getBigDecimal("amount")).isEqualByComparingTo("15000.00");
        }

        // Étape 6 : Vérifier les 39 tables JPA + absence de doublons de contraintes UNIQUE
        verifyJpaTablesAndNoDuplicateConstraints(jdbcUrl, user, password);

        // Étape 7 : Exécuter le véritable Hibernate 6 ddl-auto=validate contre MySQL 8.0
        runRealHibernateValidateOnMySql(jdbcUrl, user, password);
    }

    private void recreateTempDatabase(String baseUrl, String user, String password, String dbName) throws Exception {
        String serverUrl = baseUrl + "/?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC";
        try (Connection conn = DriverManager.getConnection(serverUrl, user, password);
             Statement st = conn.createStatement()) {
            st.execute("DROP DATABASE IF EXISTS `" + dbName + "`");
            st.execute("CREATE DATABASE `" + dbName + "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        }
    }

    private void verifyJpaTablesAndNoDuplicateConstraints(String jdbcUrl, String user, String password) throws Exception {
        try (Connection conn = DriverManager.getConnection(jdbcUrl, user, password);
             Statement st = conn.createStatement()) {
            Set<String> tables = new TreeSet<>();
            try (ResultSet rs = st.executeQuery("SHOW TABLES")) {
                while (rs.next()) {
                    String name = rs.getString(1).toLowerCase(Locale.ROOT);
                    if (!name.equals("flyway_schema_history")) {
                        tables.add(name);
                    }
                }
            }
            assertThat(tables).hasSize(48);

            // Vérifier l'unicité exacte des contraintes ajoutées par V2 (aucun doublon)
            try (ResultSet rs = st.executeQuery("""
                    SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
                    WHERE TABLE_SCHEMA = DATABASE()
                      AND TABLE_NAME = 'payments'
                      AND CONSTRAINT_NAME = 'uq_payments_payout_reference'
                    """)) {
                assertThat(rs.next()).isTrue();
                assertThat(rs.getInt(1)).isEqualTo(1);
            }
            try (ResultSet rs = st.executeQuery("""
                    SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
                    WHERE TABLE_SCHEMA = DATABASE()
                      AND TABLE_NAME = 'ledger_entries'
                      AND CONSTRAINT_NAME = 'uq_ledger_order_entry'
                    """)) {
                assertThat(rs.next()).isTrue();
                assertThat(rs.getInt(1)).isEqualTo(1);
            }
        }
    }

    private void runRealHibernateValidateOnMySql(String jdbcUrl, String user, String password) throws Exception {
        List<Class<?>> entities = scanAllJpaEntities();
        Map<String, Object> settings = new HashMap<>();
        settings.put(AvailableSettings.JAKARTA_JDBC_URL, jdbcUrl);
        settings.put(AvailableSettings.JAKARTA_JDBC_USER, user);
        settings.put(AvailableSettings.JAKARTA_JDBC_PASSWORD, password);
        settings.put(AvailableSettings.JAKARTA_JDBC_DRIVER, "com.mysql.cj.jdbc.Driver");
        settings.put(AvailableSettings.HBM2DDL_AUTO, "validate");
        settings.put(AvailableSettings.PHYSICAL_NAMING_STRATEGY, CamelCaseToUnderscoresNamingStrategy.class.getName());

        StandardServiceRegistry registry = new StandardServiceRegistryBuilder()
                .applySettings(settings)
                .build();
        try {
            MetadataSources sources = new MetadataSources(registry);
            entities.forEach(sources::addAnnotatedClass);
            Metadata metadata = sources.buildMetadata();
            SchemaManagementToolCoordinator.process(metadata, registry, settings, null);
        } finally {
            StandardServiceRegistryBuilder.destroy(registry);
        }
    }

    private int countMatches(String text, String sub) {
        int count = 0;
        int idx = 0;
        while ((idx = text.indexOf(sub, idx)) != -1) {
            count++;
            idx += sub.length();
        }
        return count;
    }
}
