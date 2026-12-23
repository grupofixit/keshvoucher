// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package compliance

// MozambiqueVATBps representa a taxa normal de IVA em Moçambique em pontos base (16.00%).
const MozambiqueVATBps int64 = 1600

// CalculateVATInclusive decompõe uma taxa bruta (com IVA incluído) em valor base
// e valor do IVA utilizando exclusivamente aritmética inteira (int64 centavos).
// Garante a invariante contábil: baseCents + vatCents == grossFeeCents.
func CalculateVATInclusive(grossFeeCents int64) (baseCents, vatCents int64) {
	if grossFeeCents <= 0 {
		return 0, 0
	}
	baseCents = (grossFeeCents*10000 + 5800) / 11600
	vatCents = grossFeeCents - baseCents
	return baseCents, vatCents
}
