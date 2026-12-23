// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package database

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
	"github.com/grupofixit/keshvoucher/internal/config"
)

type Database struct {
	Pool  *pgxpool.Pool
	Redis *redis.Client
}

func ensureDatabaseExists(ctx context.Context, cfg *config.Config) {
	adminConnStr := fmt.Sprintf(
		"postgres://%s:%s@%s:%s/postgres?sslmode=%s",
		cfg.DBUser, cfg.DBPassword, cfg.DBHost, cfg.DBPort, cfg.DBSSLMode,
	)
	adminPool, err := pgxpool.New(ctx, adminConnStr)
	if err == nil {
		defer adminPool.Close()
		var exists bool
		_ = adminPool.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname = $1)", cfg.DBName).Scan(&exists)
		if !exists {
			_, err = adminPool.Exec(ctx, fmt.Sprintf("CREATE DATABASE %s", cfg.DBName))
			if err == nil {
				log.Printf("[DB] Base de dados '%s' criada automaticamente no PostgreSQL!", cfg.DBName)
			}
		}
	}
}

func NewDatabase(ctx context.Context, cfg *config.Config) (*Database, error) {
	ensureDatabaseExists(ctx, cfg)

	connStr := fmt.Sprintf(
		"postgres://%s:%s@%s:%s/%s?sslmode=%s",
		cfg.DBUser, cfg.DBPassword, cfg.DBHost, cfg.DBPort, cfg.DBName, cfg.DBSSLMode,
	)

	poolConfig, err := pgxpool.ParseConfig(connStr)
	if err != nil {
		return nil, fmt.Errorf("erro ao configurar pool de conexão Postgres: %w", err)
	}

	poolConfig.MaxConns = 30
	poolConfig.MinConns = 5
	poolConfig.MaxConnLifetime = 1 * time.Hour
	poolConfig.MaxConnIdleTime = 15 * time.Minute

	pool, err := pgxpool.NewWithConfig(ctx, poolConfig)
	if err != nil {
		return nil, fmt.Errorf("erro ao conectar ao PostgreSQL: %w", err)
	}

	if err := pool.Ping(ctx); err != nil {
		return nil, fmt.Errorf("ping falhou ao conectar ao PostgreSQL (%s:%s): %w", cfg.DBHost, cfg.DBPort, err)
	}
	log.Printf("[DB] Conexão estabelecida com PostgreSQL em %s:%s (DB: %s)", cfg.DBHost, cfg.DBPort, cfg.DBName)

	// Conexão Redis
	rdb := redis.NewClient(&redis.Options{
		Addr:     fmt.Sprintf("%s:%s", cfg.RedisHost, cfg.RedisPort),
		Password: cfg.RedisPassword,
		DB:       0,
	})

	redisPingCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()

	if err := rdb.Ping(redisPingCtx).Err(); err != nil {
		log.Printf("[REDIS] Aviso: Não foi possível conectar ao Redis (%s:%s): %v. Algumas funções de cache/idempotência usarão fallback SQL.", cfg.RedisHost, cfg.RedisPort, err)
	} else {
		log.Printf("[REDIS] Conexão estabelecida com Redis em %s:%s", cfg.RedisHost, cfg.RedisPort)
	}

	return &Database{
		Pool:  pool,
		Redis: rdb,
	}, nil
}

func (db *Database) Close() {
	if db.Pool != nil {
		db.Pool.Close()
	}
	if db.Redis != nil {
		_ = db.Redis.Close()
	}
}

