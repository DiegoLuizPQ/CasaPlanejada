CREATE TABLE project_vault (
    seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    owner CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    key_version INT UNSIGNED NOT NULL,
    wrapped_key VARBINARY(72) NOT NULL CHECK (OCTET_LENGTH(wrapped_key)=72),
    sealed MEDIUMBLOB NOT NULL CHECK (OCTET_LENGTH(sealed)>=40),
    revision BIGINT UNSIGNED NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL,
    INDEX projects_owner (owner,updated_at,seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
