// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package config

import (
	"log"
	"os"
	"strings"
)

const (
	defaultVoucherSecret = "fixit_kesh_secret_master_key_2026_super_secure_98471"
	defaultJWTSecret     = "fixit_jwt_access_token_secret_random_hex_32_chars_now"
	defaultDBPassword    = "C@ded1234"
)

type Config struct {
	Port             string
	Env              string
	VoucherSecretKey string
	JWTSecret        string
	DBHost           string
	DBPort           string
	DBUser           string
	DBPassword       string
	DBName           string
	DBSSLMode        string
	RedisHost        string
	RedisPort        string
	RedisPassword    string
	AllowedOrigins   []string
	DefaultCommBps   int64
}

func (c *Config) IsProduction() bool {
	return strings.EqualFold(c.Env, "production") || strings.EqualFold(c.Env, "prod")
}

func (c *Config) IsDevelopment() bool {
	return strings.EqualFold(c.Env, "development") || strings.EqualFold(c.Env, "dev") || c.Env == ""
}

func getEnv(key, defaultVal string) string {
	if val, ok := os.LookupEnv(key); ok && val != "" {
		return val
	}
	return defaultVal
}

func parseCSV(val string, fallback []string) []string {
	if strings.TrimSpace(val) == "" {
		return fallback
	}
	parts := strings.Split(val, ",")
	var out []string
	for _, p := range parts {
		if trimmed := strings.TrimSpace(p); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	if len(out) == 0 {
		return fallback
	}
	return out
}

func LoadConfig() *Config {
	cfg := &Config{
		Port:             getEnv("SERVER_PORT", "8080"),
		Env:              getEnv("SERVER_ENV", "development"),
		VoucherSecretKey: getEnv("VOUCHER_SECRET_KEY", defaultVoucherSecret),
		JWTSecret:        getEnv("JWT_SECRET", defaultJWTSecret),
		DBHost:           getEnv("DB_HOST", "localhost"),
		DBPort:           getEnv("DB_PORT", "5432"),
		DBUser:           getEnv("DB_USER", "postgres"),
		DBPassword:       getEnv("DB_PASSWORD", defaultDBPassword),
		DBName:           getEnv("DB_NAME", "keshvoucher_db"),
		DBSSLMode:        getEnv("DB_SSLMODE", "disable"),
		RedisHost:        getEnv("REDIS_HOST", "localhost"),
		RedisPort:        getEnv("REDIS_PORT", "6379"),
		RedisPassword:    getEnv("REDIS_PASSWORD", ""),
		AllowedOrigins:   parseCSV(getEnv("ALLOWED_ORIGINS", ""), []string{"http://localhost:3000", "http://127.0.0.1:3000"}),
		DefaultCommBps:   100, // 1%
	}

	if cfg.IsProduction() {
		if cfg.VoucherSecretKey == defaultVoucherSecret {
			log.Fatal("[CONFIG] ERRO FATAL: VOUCHER_SECRET_KEY não pode usar o valor padrão em produção!")
		}
		if cfg.JWTSecret == defaultJWTSecret {
			log.Fatal("[CONFIG] ERRO FATAL: JWT_SECRET não pode usar o valor padrão em produção!")
		}
		if cfg.DBPassword == defaultDBPassword {
			log.Fatal("[CONFIG] ERRO FATAL: DB_PASSWORD não pode usar o valor padrão em produção!")
		}
	}

	return cfg
}
