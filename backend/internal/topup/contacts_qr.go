// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package topup

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/redis/go-redis/v9"
)

const dynamicPaymentQRTTLSeconds = 120

// ContactItem representa um contacto guardado pelo utilizador para Quick Send (N-04).
type ContactItem struct {
	ID            string    `json:"id"`
	UserID        string    `json:"user_id"`
	ContactUserID *string   `json:"contact_user_id,omitempty"`
	CustomName    string    `json:"custom_name"`
	DisplayName   string    `json:"display_name"`
	MaskedName    string    `json:"masked_name"`
	Handle        string    `json:"handle"`
	KeshIDDigits  string    `json:"kesh_id_digits"`
	PhoneNumber   string    `json:"phone_number"`
	PhoneLocal    string    `json:"phone_local"`
	Identifier    string    `json:"identifier"`
	Role          string    `json:"role"`
	IsRegistered  bool      `json:"is_registered"`
	IsFavorite    bool      `json:"is_favorite"`
	CreatedAt     time.Time `json:"created_at"`
}

// DynamicPaymentQR representa um token efémero de 120 segundos para recebimento via QR Code renovável (N-10).
type DynamicPaymentQR struct {
	QRToken          string    `json:"qr_token"`
	Payload          string    `json:"payload"`
	KeshIDDigits     string    `json:"kesh_id_digits"`
	Handle           string    `json:"handle"`
	DisplayName      string    `json:"display_name"`
	ExpiresInSeconds int       `json:"expires_in_seconds"`
	ExpiresAt        time.Time `json:"expires_at"`
}

// ResolvedDynamicQR devolve os metadados públicos do destinatário associado a um QR dinâmico válido.
type ResolvedDynamicQR struct {
	QRToken          string `json:"qr_token"`
	UserID           string `json:"user_id"`
	WalletID         string `json:"wallet_id"`
	KeshID           string `json:"kesh_id"`
	KeshIDDigits     string `json:"kesh_id_digits"`
	Handle           string `json:"handle"`
	FullName         string `json:"full_name"`
	MaskedName       string `json:"masked_name"`
	Role             string `json:"role"`
	OwnerType        string `json:"owner_type"`
	ExpiresInSeconds int    `json:"expires_in_seconds"`
}

type resolvedKeshUser struct {
	UserID             string
	WalletID           string
	FullName           string
	Username           string
	UsernameCustomized bool
	KeshID             string
	KeshIDDigits       string
	Handle             string
	PhoneNumber        string
	PhoneLocal         string
	Role               string
	OwnerType          string
}

var (
	contactsTableOnce sync.Once
	contactsTableName = "user_contacts"
)

func (s *TopupService) resolveContactsTable(ctx context.Context) string {
	contactsTableOnce.Do(func() {
		var exists bool
		if err := s.pool.QueryRow(ctx, `
			SELECT EXISTS (
				SELECT 1 FROM information_schema.tables
				WHERE table_schema = 'public' AND table_name = 'user_contacts'
			)
		`).Scan(&exists); err == nil && exists {
			contactsTableName = "user_contacts"
			return
		}
		if err := s.pool.QueryRow(ctx, `
			SELECT EXISTS (
				SELECT 1 FROM information_schema.tables
				WHERE table_schema = 'public' AND table_name = 'contacts'
			)
		`).Scan(&exists); err == nil && exists {
			contactsTableName = "contacts"
			return
		}
		// Fallback idempotente caso ainda não exista nenhuma das tabelas
		_, _ = s.pool.Exec(ctx, `
			CREATE TABLE IF NOT EXISTS user_contacts (
				id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
				user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
				contact_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
				custom_name VARCHAR(150) NOT NULL DEFAULT '',
				phone_number VARCHAR(20) DEFAULT '',
				kesh_id VARCHAR(30) DEFAULT '',
				is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
				created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
				updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
			)
		`)
		contactsTableName = "user_contacts"
	})
	// Garantir colunas auxiliares sem quebrar constraints existentes
	_, _ = s.pool.Exec(ctx, fmt.Sprintf(`
		ALTER TABLE %s ADD COLUMN IF NOT EXISTS contact_user_id UUID REFERENCES users(id) ON DELETE SET NULL;
		ALTER TABLE %s ADD COLUMN IF NOT EXISTS custom_name VARCHAR(150) NOT NULL DEFAULT '';
		ALTER TABLE %s ADD COLUMN IF NOT EXISTS phone_number VARCHAR(20) DEFAULT '';
		ALTER TABLE %s ADD COLUMN IF NOT EXISTS kesh_id VARCHAR(30) DEFAULT '';
		ALTER TABLE %s ADD COLUMN IF NOT EXISTS is_favorite BOOLEAN NOT NULL DEFAULT FALSE;
	`, contactsTableName, contactsTableName, contactsTableName, contactsTableName, contactsTableName))
	return contactsTableName
}

func normalizeMozPhoneCanonical(raw string) (string, bool) {
	digits := strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(strings.TrimSpace(raw), " ", ""), "-", ""), "+", "")
	if len(digits) == 9 && strings.HasPrefix(digits, "8") && isAllDigits(digits) {
		return "+258" + digits, true
	}
	if len(digits) == 12 && strings.HasPrefix(digits, "2588") && isAllDigits(digits) {
		return "+" + digits, true
	}
	return "", false
}

func (s *TopupService) resolveKeshUserByIdentifier(ctx context.Context, rawIdent string) (*resolvedKeshUser, error) {
	clean := strings.TrimSpace(rawIdent)
	if clean == "" {
		return nil, errors.New("identificador obrigatório")
	}

	if resolvedIdent, isDyn, qrErr := s.tryResolveDynamicQRIdentifier(ctx, clean); isDyn {
		if qrErr != nil {
			return nil, qrErr
		}
		clean = resolvedIdent
	}

	clean = strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(clean), "@"))
	variations := normalizeIdentifierVariations(clean)
	var keshIDCandidates []string
	keshDigits := strings.ReplaceAll(strings.ReplaceAll(clean, " ", ""), "-", "")
	if len(keshDigits) == 6 && isAllDigits(keshDigits) {
		keshIDCandidates = []string{
			"KSH-CUST-" + keshDigits,
			"KSH-AGENT-" + keshDigits,
			"KSH-MERCH-" + keshDigits,
			"KSH-ADM-" + keshDigits,
		}
	}

	var u resolvedKeshUser
	err := s.pool.QueryRow(ctx, `
		SELECT u.id::TEXT,
		       COALESCE(w.id::TEXT, ''),
		       u.full_name,
		       COALESCE(u.username, ''),
		       COALESCE(u.username_customized, FALSE),
		       COALESCE(u.kesh_id, ''),
		       COALESCE(u.phone_number, ''),
		       COALESCE(u.role, 'CONSUMER'),
		       COALESCE(w.owner_type, 'CONSUMER')
		FROM users u
		LEFT JOIN wallets w ON w.user_id = u.id AND w.is_active = TRUE AND w.owner_type IN ('CONSUMER', 'AGENT', 'MERCHANT', 'SYSTEM_ESCROW')
		WHERE u.status = 'ACTIVE'
		  AND (
		      LOWER(COALESCE(u.kesh_id, '')) = LOWER($2)
		      OR UPPER(COALESCE(u.kesh_id, '')) = ANY($3)
		      OR LOWER(COALESCE(u.username, '')) = LOWER($2)
		      OR u.phone_number = ANY($1)
		      OR COALESCE(w.phone_number, '') = ANY($1)
		      OR u.id::TEXT = $2
		  )
		ORDER BY w.created_at ASC NULLS LAST
		LIMIT 1
	`, variations, clean, keshIDCandidates).Scan(
		&u.UserID,
		&u.WalletID,
		&u.FullName,
		&u.Username,
		&u.UsernameCustomized,
		&u.KeshID,
		&u.PhoneNumber,
		&u.Role,
		&u.OwnerType,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("utilizador não encontrado")
		}
		return nil, fmt.Errorf("erro ao resolver utilizador: %w", err)
	}

	u.FullName = strings.TrimSpace(u.FullName)
	u.KeshIDDigits = DigitsOnlyKeshID(u.KeshID)
	u.Handle = buildUserHandle(u.Username, u.UsernameCustomized, u.KeshID)
	u.PhoneLocal = formatLocalMozPhone(u.PhoneNumber)
	return &u, nil
}

func hydrateContactItem(c *ContactItem, regFullName, regUsername string, regUsernameCust bool, regKeshID, regPhone, regRole string) {
	c.IsRegistered = c.ContactUserID != nil && strings.TrimSpace(*c.ContactUserID) != ""
	if c.IsRegistered {
		c.Role = strings.TrimSpace(regRole)
		if c.Role == "" {
			c.Role = "CONSUMER"
		}
		c.KeshIDDigits = DigitsOnlyKeshID(regKeshID)
		c.Handle = buildUserHandle(regUsername, regUsernameCust, regKeshID)
		if strings.TrimSpace(regPhone) != "" {
			c.PhoneNumber = strings.TrimSpace(regPhone)
		}
		c.PhoneLocal = formatLocalMozPhone(c.PhoneNumber)
		c.MaskedName = MaskFullName(regFullName)
		if strings.TrimSpace(c.CustomName) != "" {
			c.DisplayName = strings.TrimSpace(c.CustomName)
		} else if c.Role == "MERCHANT_ADMIN" || c.Role == "AGENT_POS" {
			c.DisplayName = strings.TrimSpace(regFullName)
		} else {
			c.DisplayName = c.MaskedName
		}
		if c.Handle != "" {
			c.Identifier = c.Handle
		} else if c.KeshIDDigits != "" {
			c.Identifier = c.KeshIDDigits
		} else {
			c.Identifier = c.PhoneLocal
		}
		return
	}

	c.Role = "UNREGISTERED"
	c.PhoneLocal = formatLocalMozPhone(c.PhoneNumber)
	c.DisplayName = strings.TrimSpace(c.CustomName)
	if c.DisplayName == "" {
		c.DisplayName = "Contacto " + c.PhoneLocal
	}
	c.MaskedName = c.DisplayName
	c.Identifier = c.PhoneLocal
}

// ListContacts devolve a lista de contactos e favoritos do utilizador ordenada por favoritos primeiro (N-04).
func (s *TopupService) ListContacts(ctx context.Context, userID string) ([]ContactItem, error) {
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return nil, errors.New("user_id obrigatório")
	}
	tbl := s.resolveContactsTable(ctx)

	query := fmt.Sprintf(`
		SELECT c.id::TEXT,
		       c.user_id::TEXT,
		       c.contact_user_id::TEXT,
		       COALESCE(c.custom_name, ''),
		       COALESCE(c.phone_number, ''),
		       COALESCE(c.kesh_id, ''),
		       COALESCE(c.is_favorite, FALSE),
		       c.created_at,
		       COALESCE(u.full_name, ''),
		       COALESCE(u.username, ''),
		       COALESCE(u.username_customized, FALSE),
		       COALESCE(u.kesh_id, ''),
		       COALESCE(u.phone_number, ''),
		       COALESCE(u.role, 'CONSUMER')
		FROM %s c
		LEFT JOIN users u ON u.id = c.contact_user_id
		WHERE c.user_id = $1
		ORDER BY c.is_favorite DESC, c.created_at DESC
		LIMIT 200
	`, tbl)

	rows, err := s.pool.Query(ctx, query, userID)
	if err != nil {
		return nil, fmt.Errorf("erro ao listar contactos: %w", err)
	}
	defer rows.Close()

	items := make([]ContactItem, 0)
	for rows.Next() {
		var (
			c               ContactItem
			storedKeshID    string
			regFullName     string
			regUsername     string
			regUsernameCust bool
			regKeshID       string
			regPhone        string
			regRole         string
		)
		if err := rows.Scan(
			&c.ID,
			&c.UserID,
			&c.ContactUserID,
			&c.CustomName,
			&c.PhoneNumber,
			&storedKeshID,
			&c.IsFavorite,
			&c.CreatedAt,
			&regFullName,
			&regUsername,
			&regUsernameCust,
			&regKeshID,
			&regPhone,
			&regRole,
		); err != nil {
			return nil, err
		}
		if regKeshID == "" {
			regKeshID = storedKeshID
		}
		hydrateContactItem(&c, regFullName, regUsername, regUsernameCust, regKeshID, regPhone, regRole)
		items = append(items, c)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return items, nil
}

// AddContact adiciona ou atualiza um contacto resolvendo @username, telemóvel de 9 dígitos ou ID Mãe de 6 dígitos (N-04).
func (s *TopupService) AddContact(ctx context.Context, userID, rawIdentifier, customName string) (*ContactItem, error) {
	userID = strings.TrimSpace(userID)
	rawIdentifier = strings.TrimSpace(rawIdentifier)
	customName = strings.TrimSpace(customName)

	if userID == "" {
		return nil, errors.New("user_id obrigatório")
	}
	if rawIdentifier == "" {
		return nil, errors.New("informe o @username, ID Mãe de 6 dígitos ou número de telemóvel")
	}

	tbl := s.resolveContactsTable(ctx)

	var (
		contactUserID *string
		phoneToStore  string
		keshIDToStore string
		resolvedUser  *resolvedKeshUser
	)

	if u, err := s.resolveKeshUserByIdentifier(ctx, rawIdentifier); err == nil && u != nil {
		if u.UserID == userID {
			return nil, errors.New("não pode adicionar a sua própria conta à lista de contactos")
		}
		resolvedUser = u
		uid := u.UserID
		contactUserID = &uid
		phoneToStore = u.PhoneNumber
		keshIDToStore = u.KeshID
		if customName == "" {
			if u.Role == "MERCHANT_ADMIN" || u.Role == "AGENT_POS" {
				customName = u.FullName
			} else {
				customName = MaskFullName(u.FullName)
			}
		}
	} else {
		normPhone, ok := normalizeMozPhoneCanonical(strings.TrimPrefix(rawIdentifier, "@"))
		if !ok {
			return nil, errors.New("utilizador não encontrado (para guardar contacto não registado, informe um telemóvel válido de 9 dígitos)")
		}
		phoneToStore = normPhone
		if customName == "" {
			customName = "Contacto " + formatLocalMozPhone(normPhone)
		}
	}

	// Evitar duplicados por (user_id, contact_user_id) ou (user_id, phone_number)
	var existingID string
	if contactUserID != nil {
		_ = s.pool.QueryRow(ctx, fmt.Sprintf(`
			SELECT id::TEXT FROM %s WHERE user_id = $1 AND contact_user_id = $2::UUID LIMIT 1
		`, tbl), userID, *contactUserID).Scan(&existingID)
	}
	if existingID == "" && phoneToStore != "" {
		_ = s.pool.QueryRow(ctx, fmt.Sprintf(`
			SELECT id::TEXT FROM %s WHERE user_id = $1 AND phone_number = $2 LIMIT 1
		`, tbl), userID, phoneToStore).Scan(&existingID)
	}

	identifierToStore := rawIdentifier
	if resolvedUser != nil {
		if h := buildUserHandle(resolvedUser.Username, resolvedUser.UsernameCustomized, resolvedUser.KeshID); h != "" {
			identifierToStore = h
		} else if resolvedUser.PhoneNumber != "" {
			identifierToStore = resolvedUser.PhoneNumber
		}
	} else if phoneToStore != "" {
		identifierToStore = phoneToStore
	}

	var item ContactItem
	if existingID != "" {
		err := s.pool.QueryRow(ctx, fmt.Sprintf(`
			UPDATE %s
			SET contact_user_id = COALESCE($2::UUID, contact_user_id),
			    custom_name = CASE WHEN $3 <> '' THEN $3 ELSE custom_name END,
			    display_name = CASE WHEN $3 <> '' THEN $3 ELSE display_name END,
			    identifier = CASE WHEN $6 <> '' THEN $6 ELSE identifier END,
			    phone_number = CASE WHEN $4 <> '' THEN $4 ELSE phone_number END,
			    kesh_id = CASE WHEN $5 <> '' THEN $5 ELSE kesh_id END
			WHERE id = $1 AND user_id = $7
			RETURNING id::TEXT, user_id::TEXT, contact_user_id::TEXT, COALESCE(custom_name, ''),
			          COALESCE(phone_number, ''), COALESCE(is_favorite, FALSE), created_at
		`, tbl), existingID, contactUserID, customName, phoneToStore, keshIDToStore, identifierToStore, userID).Scan(
			&item.ID, &item.UserID, &item.ContactUserID, &item.CustomName, &item.PhoneNumber, &item.IsFavorite, &item.CreatedAt,
		)
		if err != nil {
			return nil, fmt.Errorf("falha ao atualizar contacto existente: %w", err)
		}
	} else {
		err := s.pool.QueryRow(ctx, fmt.Sprintf(`
			INSERT INTO %s (user_id, contact_user_id, custom_name, display_name, identifier, phone_number, kesh_id, is_favorite)
			VALUES ($1, $2::UUID, $3, $3, $4, $5, $6, FALSE)
			RETURNING id::TEXT, user_id::TEXT, contact_user_id::TEXT, COALESCE(custom_name, ''),
			          COALESCE(phone_number, ''), COALESCE(is_favorite, FALSE), created_at
		`, tbl), userID, contactUserID, customName, identifierToStore, phoneToStore, keshIDToStore).Scan(
			&item.ID, &item.UserID, &item.ContactUserID, &item.CustomName, &item.PhoneNumber, &item.IsFavorite, &item.CreatedAt,
		)
		if err != nil {
			return nil, fmt.Errorf("falha ao adicionar contacto: %w", err)
		}
	}

	if resolvedUser != nil {
		hydrateContactItem(&item, resolvedUser.FullName, resolvedUser.Username, resolvedUser.UsernameCustomized, resolvedUser.KeshID, resolvedUser.PhoneNumber, resolvedUser.Role)
	} else {
		hydrateContactItem(&item, "", "", false, "", item.PhoneNumber, "")
	}
	return &item, nil
}

// ToggleContactFavorite alterna o estado de favorito (Quick Send) de um contacto do utilizador (N-04).
func (s *TopupService) ToggleContactFavorite(ctx context.Context, userID, contactID string) (*ContactItem, error) {
	userID = strings.TrimSpace(userID)
	contactID = strings.TrimSpace(contactID)
	if userID == "" || contactID == "" {
		return nil, errors.New("user_id e contact_id são obrigatórios")
	}
	tbl := s.resolveContactsTable(ctx)

	var c ContactItem
	err := s.pool.QueryRow(ctx, fmt.Sprintf(`
		UPDATE %s
		SET is_favorite = NOT COALESCE(is_favorite, FALSE)
		WHERE id = $1 AND user_id = $2
		RETURNING id::TEXT, user_id::TEXT, contact_user_id::TEXT, COALESCE(custom_name, ''),
		          COALESCE(phone_number, ''), COALESCE(is_favorite, FALSE), created_at
	`, tbl), contactID, userID).Scan(
		&c.ID, &c.UserID, &c.ContactUserID, &c.CustomName, &c.PhoneNumber, &c.IsFavorite, &c.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("contacto não encontrado")
		}
		return nil, fmt.Errorf("erro ao atualizar favorito do contacto: %w", err)
	}

	if c.ContactUserID != nil && *c.ContactUserID != "" {
		if u, uErr := s.resolveKeshUserByIdentifier(ctx, *c.ContactUserID); uErr == nil && u != nil {
			hydrateContactItem(&c, u.FullName, u.Username, u.UsernameCustomized, u.KeshID, u.PhoneNumber, u.Role)
			return &c, nil
		}
	}
	hydrateContactItem(&c, "", "", false, "", c.PhoneNumber, "")
	return &c, nil
}

// DeleteContact remove um contacto da lista pessoal do utilizador (N-04).
func (s *TopupService) DeleteContact(ctx context.Context, userID, contactID string) error {
	userID = strings.TrimSpace(userID)
	contactID = strings.TrimSpace(contactID)
	if userID == "" || contactID == "" {
		return errors.New("user_id e contact_id são obrigatórios")
	}
	tbl := s.resolveContactsTable(ctx)

	tag, err := s.pool.Exec(ctx, fmt.Sprintf(`
		DELETE FROM %s WHERE id = $1 AND user_id = $2
	`, tbl), contactID, userID)
	if err != nil {
		return fmt.Errorf("erro ao remover contacto: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return errors.New("contacto não encontrado")
	}
	return nil
}

// RecipientSuggestion representa uma sugestão segura de destinatário para autofill (@).
// Nunca expõe dados privados (email, BI, saldo) nem permite enumeração por prefixo de utilizadores públicos.
type RecipientSuggestion struct {
	Identifier   string `json:"identifier"`
	Handle       string `json:"handle"`
	DisplayName  string `json:"display_name"`
	KeshIDDigits string `json:"kesh_id_digits"`
	Role         string `json:"role"`
	Source       string `json:"source"` // CONTACT | RECENT | PUBLIC
	IsFavorite   bool   `json:"is_favorite"`
}

// SuggestRecipients devolve sugestões priorizando:
// 1) Contactos pessoais do utilizador (pesquisa por prefixo segura, ordenados por favoritos);
// 2) Destinatários a quem o utilizador já transferiu antes (após transferir, o @ fica visível para o remetente);
// 3) Utilizador público com public_discoverable=TRUE APENAS por correspondência EXATA (anti-enumeração).
func (s *TopupService) SuggestRecipients(ctx context.Context, userID, walletID, rawQuery string) ([]RecipientSuggestion, error) {
	userID = strings.TrimSpace(userID)
	walletID = strings.TrimSpace(walletID)
	clean := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(rawQuery), "@"))
	cleanLower := strings.ToLower(clean)

	results := make([]RecipientSuggestion, 0, 12)
	seen := make(map[string]bool)

	// 1. Contactos do próprio utilizador (ordenados por favoritos e uso recente)
	contacts, err := s.ListContacts(ctx, userID)
	if err == nil {
		for _, c := range contacts {
			handleClean := strings.ToLower(strings.TrimPrefix(c.Handle, "@"))
			nameLower := strings.ToLower(c.DisplayName)
			phoneLocal := strings.ToLower(c.PhoneLocal)
			keshDigits := strings.ToLower(c.KeshIDDigits)

			matches := cleanLower == "" ||
				strings.Contains(handleClean, cleanLower) ||
				strings.Contains(nameLower, cleanLower) ||
				(phoneLocal != "" && strings.HasPrefix(phoneLocal, cleanLower)) ||
				(keshDigits != "" && strings.HasPrefix(keshDigits, cleanLower))
			if !matches {
				continue
			}
			ident := c.Handle
			if ident == "" {
				ident = c.PhoneLocal
			}
			if seen[strings.ToLower(ident)] {
				continue
			}
			seen[strings.ToLower(ident)] = true
			results = append(results, RecipientSuggestion{
				Identifier:   ident,
				Handle:       c.Handle,
				DisplayName:  c.DisplayName,
				KeshIDDigits: c.KeshIDDigits,
				Role:         c.Role,
				Source:       "CONTACT",
				IsFavorite:   c.IsFavorite,
			})
			if len(results) >= 6 {
				break
			}
		}
	}

	// 2. Destinatários recentes do histórico do remetente (após fazer transferência, o @ fica visível para quem enviou)
	if walletID != "" && len(results) < 8 {
		rows, qErr := s.pool.Query(ctx, `
			SELECT DISTINCT ON (cw.id)
			       COALESCE(u.full_name, cw.owner_name),
			       COALESCE(u.username, ''),
			       COALESCE(u.username_customized, FALSE),
			       COALESCE(u.kesh_id, ''),
			       COALESCE(u.phone_number, cw.phone_number, ''),
			       COALESCE(u.role, cw.owner_type)
			FROM ledger_transactions lt
			JOIN wallets cw ON cw.id = lt.credit_wallet_id
			LEFT JOIN users u ON u.id = cw.user_id
			WHERE lt.debit_wallet_id = $1
			  AND lt.credit_wallet_id <> $1
			  AND cw.owner_type IN ('CONSUMER', 'AGENT', 'MERCHANT')
			  AND COALESCE(lt.is_private, FALSE) = FALSE
			ORDER BY cw.id, lt.created_at DESC
			LIMIT 20
		`, walletID)
		if qErr == nil {
			defer rows.Close()
			for rows.Next() {
				var fullName, uname, keshID, phone, role string
				var unameCust bool
				if err := rows.Scan(&fullName, &uname, &unameCust, &keshID, &phone, &role); err != nil {
					continue
				}
				handle := buildUserHandle(uname, unameCust, keshID)
				digits := DigitsOnlyKeshID(keshID)
				phoneLocal := formatLocalMozPhone(phone)
				disp := fullName
				if role == "CONSUMER" {
					disp = MaskFullName(fullName)
				}
				matches := cleanLower == "" ||
					strings.Contains(strings.ToLower(strings.TrimPrefix(handle, "@")), cleanLower) ||
					strings.Contains(strings.ToLower(disp), cleanLower) ||
					(phoneLocal != "" && strings.HasPrefix(phoneLocal, cleanLower)) ||
					(digits != "" && strings.HasPrefix(digits, cleanLower))
				if !matches {
					continue
				}
				ident := handle
				if ident == "" {
					ident = phoneLocal
				}
				if seen[strings.ToLower(ident)] {
					continue
				}
				seen[strings.ToLower(ident)] = true
				results = append(results, RecipientSuggestion{
					Identifier:   ident,
					Handle:       handle,
					DisplayName:  disp,
					KeshIDDigits: digits,
					Role:         role,
					Source:       "RECENT",
				})
				if len(results) >= 8 {
					break
				}
			}
		}
	}

	// 3. Pesquisa pública ANTI-ENUMERAÇÃO: só devolve se houver correspondência EXATA e public_discoverable=TRUE
	if len(clean) >= 3 {
		if u, uErr := s.resolveKeshUserByIdentifier(ctx, clean); uErr == nil && u != nil && u.UserID != userID {
			var discoverable bool
			_ = s.pool.QueryRow(ctx, "SELECT COALESCE(public_discoverable, TRUE) FROM users WHERE id = $1", u.UserID).Scan(&discoverable)
			if discoverable {
				handle := buildUserHandle(u.Username, u.UsernameCustomized, u.KeshID)
				ident := handle
				if ident == "" {
					ident = formatLocalMozPhone(u.PhoneNumber)
				}
				if !seen[strings.ToLower(ident)] {
					disp := u.FullName
					if u.Role == "CONSUMER" {
						disp = MaskFullName(u.FullName)
					}
					results = append(results, RecipientSuggestion{
						Identifier:   ident,
						Handle:       handle,
						DisplayName:  disp,
						KeshIDDigits: DigitsOnlyKeshID(u.KeshID),
						Role:         u.Role,
						Source:       "PUBLIC",
					})
				}
			}
		}
	}

	return results, nil
}

// GetVisibilitySetting devolve se a conta pode ser encontrada por pesquisa exata pública.
func (s *TopupService) GetVisibilitySetting(ctx context.Context, userID string) (bool, error) {
	var vis bool
	err := s.pool.QueryRow(ctx, "SELECT COALESCE(public_discoverable, TRUE) FROM users WHERE id = $1", userID).Scan(&vis)
	return vis, err
}

// UpdateVisibilitySetting ativa ou desativa a visibilidade pública do utilizador.
func (s *TopupService) UpdateVisibilitySetting(ctx context.Context, userID string, discoverable bool) (bool, error) {
	_, err := s.pool.Exec(ctx, "UPDATE users SET public_discoverable = $2, updated_at = NOW() WHERE id = $1", userID, discoverable)
	return discoverable, err
}

func dynamicQRSecret() []byte {
	sec := strings.TrimSpace(os.Getenv("VOUCHER_SECRET_KEY"))
	if sec == "" {
		sec = strings.TrimSpace(os.Getenv("JWT_SECRET"))
	}
	if sec == "" {
		sec = "keshvoucher_dynamic_qr_fallback_key_fixit"
	}
	return []byte(sec)
}

func buildStatelessDynamicQRToken(keshDigits string, expUnix int64) string {
	expHex := strings.ToUpper(strconv.FormatInt(expUnix, 16))
	msg := fmt.Sprintf("DYNQR|%s|%s", expHex, keshDigits)
	mac := hmac.New(sha256.New, dynamicQRSecret())
	mac.Write([]byte(msg))
	sig := strings.ToUpper(hex.EncodeToString(mac.Sum(nil)))[:16]
	return fmt.Sprintf("KQR-S1-%s-%s-%s", expHex, keshDigits, sig)
}

func verifyStatelessDynamicQRToken(token string) (string, int, error) {
	parts := strings.Split(strings.ToUpper(strings.TrimSpace(token)), "-")
	// Formato esperado: KQR-S1-<EXPHEX>-<KESHDIGITS>-<SIG16>
	if len(parts) != 5 || parts[0] != "KQR" || parts[1] != "S1" {
		return "", 0, errors.New("token de QR dinâmico inválido")
	}
	expHex, keshDigits, gotSig := parts[2], parts[3], parts[4]
	if !isAllDigits(keshDigits) {
		return "", 0, errors.New("identificador de QR dinâmico inválido")
	}
	expUnix, err := strconv.ParseInt(expHex, 16, 64)
	if err != nil {
		return "", 0, errors.New("timestamp de QR dinâmico inválido")
	}
	expected := buildStatelessDynamicQRToken(keshDigits, expUnix)
	expectedParts := strings.Split(expected, "-")
	expectedSig := expectedParts[len(expectedParts)-1]
	if !hmac.Equal([]byte(gotSig), []byte(expectedSig)) {
		return "", 0, errors.New("assinatura de QR dinâmico inválida")
	}
	rem := int(expUnix - time.Now().UTC().Unix())
	if rem <= 0 {
		return "", 0, errors.New("este QR Code dinâmico expirou (renova automaticamente a cada 120 segundos)")
	}
	return keshDigits, rem, nil
}

func extractDynamicQRToken(raw string) (string, bool) {
	s := strings.TrimSpace(raw)
	// Suporta URLs completas do portal (ex: https://kesh.grupofixit.co.mz/?pay_qr=KQR-...)
	if idx := strings.Index(strings.ToLower(s), "pay_qr="); idx >= 0 {
		sub := s[idx+len("pay_qr="):]
		if amp := strings.IndexByte(sub, '&'); amp >= 0 {
			sub = sub[:amp]
		}
		sub = strings.ReplaceAll(sub, "%3A", ":")
		sub = strings.ReplaceAll(sub, "%3a", ":")
		s = strings.TrimSpace(sub)
	}
	upper := strings.ToUpper(s)
	if strings.HasPrefix(upper, "KESH_DYN:") {
		s = strings.TrimSpace(s[len("KESH_DYN:"):])
		upper = strings.ToUpper(s)
	}
	if strings.HasPrefix(upper, "KQR-") {
		return upper, true
	}
	return "", false
}

func (s *TopupService) effectiveRedis(redisClient *redis.Client) *redis.Client {
	if redisClient != nil {
		return redisClient
	}
	return s.redis
}

// GenerateDynamicPaymentQR gera um token de QR Code dinâmico com validade estrita de 120 segundos (N-10).
// Armazena dyn_qr:<token> -> kesh_id no Redis (com fallback determinístico HMAC/timestamp caso Redis esteja indisponível).
func (s *TopupService) GenerateDynamicPaymentQR(ctx context.Context, redisClient *redis.Client, userID string) (*DynamicPaymentQR, error) {
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return nil, errors.New("user_id obrigatório")
	}

	var (
		fullName           string
		username           string
		usernameCustomized bool
		keshID             string
		role               string
	)
	err := s.pool.QueryRow(ctx, `
		SELECT full_name,
		       COALESCE(username, ''),
		       COALESCE(username_customized, FALSE),
		       COALESCE(kesh_id, ''),
		       COALESCE(role, 'CONSUMER')
		FROM users
		WHERE id = $1 AND status = 'ACTIVE'
	`, userID).Scan(&fullName, &username, &usernameCustomized, &keshID, &role)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("utilizador não encontrado ou inativo")
		}
		return nil, fmt.Errorf("erro ao gerar QR dinâmico: %w", err)
	}

	keshDigits := DigitsOnlyKeshID(keshID)
	if keshDigits == "" {
		return nil, errors.New("a conta ainda não possui ID Mãe atribuído")
	}

	now := time.Now().UTC()
	ttl := time.Duration(dynamicPaymentQRTTLSeconds) * time.Second
	expiresAt := now.Add(ttl)

	var qrToken string
	rdb := s.effectiveRedis(redisClient)
	storedInRedis := false
	if rdb != nil {
		randBytes := make([]byte, 10)
		if _, rErr := rand.Read(randBytes); rErr == nil {
			candidate := "KQR-" + strings.ToUpper(hex.EncodeToString(randBytes))
			valToStore := keshID
			if strings.TrimSpace(valToStore) == "" {
				valToStore = keshDigits
			}
			if setErr := rdb.Set(ctx, "dyn_qr:"+candidate, valToStore, ttl).Err(); setErr == nil {
				qrToken = candidate
				storedInRedis = true
			}
		}
	}
	if !storedInRedis {
		qrToken = buildStatelessDynamicQRToken(keshDigits, expiresAt.Unix())
	}

	displayName := MaskFullName(fullName)
	if role == "MERCHANT_ADMIN" || role == "AGENT_POS" || role == "SUPER_ADMIN" {
		displayName = strings.TrimSpace(fullName)
	}

	return &DynamicPaymentQR{
		QRToken:          qrToken,
		Payload:          "KESH_DYN:" + qrToken,
		KeshIDDigits:     keshDigits,
		Handle:           buildUserHandle(username, usernameCustomized, keshID),
		DisplayName:      displayName,
		ExpiresInSeconds: dynamicPaymentQRTTLSeconds,
		ExpiresAt:        expiresAt,
	}, nil
}

// ResolveQRTokenIfDynamic verifica se ident é um token KQR-... (ou KESH_DYN:KQR-...) e devolve o kesh_id correspondente.
// Caso não seja um token dinâmico, devolve ident inalterado.
func (s *TopupService) ResolveQRTokenIfDynamic(ctx context.Context, redisClient *redis.Client, ident string) (string, error) {
	token, isDyn := extractDynamicQRToken(ident)
	if !isDyn {
		return ident, nil
	}

	if strings.HasPrefix(token, "KQR-S1-") {
		digits, _, err := verifyStatelessDynamicQRToken(token)
		if err != nil {
			return "", err
		}
		return digits, nil
	}

	rdb := s.effectiveRedis(redisClient)
	if rdb == nil {
		return "", errors.New("serviço de cache temporariamente indisponível para validar este QR dinâmico")
	}
	keshID, err := rdb.Get(ctx, "dyn_qr:"+token).Result()
	if err != nil || strings.TrimSpace(keshID) == "" {
		return "", errors.New("este QR Code dinâmico expirou ou já não é válido (renova a cada 120 segundos)")
	}
	return strings.TrimSpace(keshID), nil
}

func (s *TopupService) tryResolveDynamicQRIdentifier(ctx context.Context, ident string) (string, bool, error) {
	_, isDyn := extractDynamicQRToken(ident)
	if !isDyn {
		return ident, false, nil
	}
	resolved, err := s.ResolveQRTokenIfDynamic(ctx, s.redis, ident)
	return resolved, true, err
}

// ResolveDynamicPaymentQR valida um token KQR-... e devolve os dados completos e mascarados do destinatário (N-10).
func (s *TopupService) ResolveDynamicPaymentQR(ctx context.Context, redisClient *redis.Client, qrToken string) (*ResolvedDynamicQR, error) {
	token, isDyn := extractDynamicQRToken(qrToken)
	if !isDyn {
		return nil, errors.New("formato de QR dinâmico inválido (esperado KQR-...)")
	}

	var (
		resolvedIdent string
		remSeconds    = dynamicPaymentQRTTLSeconds
	)
	if strings.HasPrefix(token, "KQR-S1-") {
		digits, rem, err := verifyStatelessDynamicQRToken(token)
		if err != nil {
			return nil, err
		}
		resolvedIdent = digits
		remSeconds = rem
	} else {
		rdb := s.effectiveRedis(redisClient)
		if rdb == nil {
			return nil, errors.New("serviço Redis indisponível para validar QR dinâmico")
		}
		val, err := rdb.Get(ctx, "dyn_qr:"+token).Result()
		if err != nil || strings.TrimSpace(val) == "" {
			return nil, errors.New("este QR Code dinâmico expirou ou é inválido")
		}
		resolvedIdent = strings.TrimSpace(val)
		if d, ttlErr := rdb.TTL(ctx, "dyn_qr:"+token).Result(); ttlErr == nil && d > 0 {
			remSeconds = int(d.Seconds())
		}
	}

	u, err := s.resolveKeshUserByIdentifier(ctx, resolvedIdent)
	if err != nil {
		return nil, err
	}

	masked := MaskFullName(u.FullName)
	if u.Role == "MERCHANT_ADMIN" || u.Role == "AGENT_POS" || u.Role == "SUPER_ADMIN" {
		masked = u.FullName
	}

	return &ResolvedDynamicQR{
		QRToken:          token,
		UserID:           u.UserID,
		WalletID:         u.WalletID,
		KeshID:           u.KeshID,
		KeshIDDigits:     u.KeshIDDigits,
		Handle:           u.Handle,
		FullName:         u.FullName,
		MaskedName:       masked,
		Role:             u.Role,
		OwnerType:        u.OwnerType,
		ExpiresInSeconds: remSeconds,
	}, nil
}
