// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package httputil

import (
	"encoding/json"
	"net/http"
)

const (
	CodeInsufficientFunds = "INSUFFICIENT_FUNDS"
	CodePinRequired       = "PIN_REQUIRED"
	CodePinInvalid        = "PIN_INVALID"
	CodePinLocked         = "PIN_LOCKED"
	CodeLimitExceeded     = "LIMIT_EXCEEDED"
	CodeVoucherExpired    = "VOUCHER_EXPIRED"
	CodeRateLimited       = "RATE_LIMITED"
	CodeUnauthorized      = "UNAUTHORIZED"
	CodeForbidden         = "FORBIDDEN"
	CodeValidation        = "VALIDATION_ERROR"
	CodeNotFound          = "NOT_FOUND"
)

// APIError representa o envelope JSON padronizado de erro da API KeshVoucher.
type APIError struct {
	Error string `json:"error"`
	Code  string `json:"code"`
}

// WriteError escreve uma resposta de erro JSON segura sem concatenação de strings.
func WriteError(w http.ResponseWriter, status int, code, message string) {
	if code == "" {
		code = CodeValidation
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(APIError{
		Error: message,
		Code:  code,
	})
}
