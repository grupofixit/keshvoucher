// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package accounting

import (
	"crypto/ed25519"
	"crypto/rand"
	"math"
	"testing"
)

func TestVATInclusiveExample(t *testing.T) {
	gross, _ := NewMoney(1500, "MZN")
	base, vat, err := CalculateVATInclusive(gross)
	if err != nil {
		t.Fatalf("erro inesperado: %v", err)
	}
	if vat.AmountCents != 207 || base.AmountCents != 1293 {
		t.Fatalf("esperado base=1293 vat=207, obtido base=%d vat=%d", base.AmountCents, vat.AmountCents)
	}
	if base.AmountCents+vat.AmountCents != gross.AmountCents {
		t.Fatalf("invariante violada: %d + %d != %d", base.AmountCents, vat.AmountCents, gross.AmountCents)
	}
}

func TestSplitLargestRemainderConservation(t *testing.T) {
	cases := []struct {
		total   int64
		weights []int64
	}{
		{100, []int64{1, 1, 1}},
		{1000, []int64{33, 33, 34}},
		{1501, []int64{17, 29, 54}},
		{1, []int64{1, 2, 3, 4}},
		{99999999, []int64{123, 456, 789, 321}},
	}
	for _, tc := range cases {
		m, _ := NewMoney(tc.total, "MZN")
		parts, err := SplitLargestRemainder(m, tc.weights)
		if err != nil {
			t.Fatalf("erro inesperado: %v", err)
		}
		var sum int64
		for _, p := range parts {
			sum += p.AmountCents
		}
		if sum != tc.total {
			t.Fatalf("soma %d != total %d para pesos %v", sum, tc.total, tc.weights)
		}
	}
}

func TestMoneyOverflowDetection(t *testing.T) {
	maxM, _ := NewMoney(math.MaxInt64, "MZN")
	one, _ := NewMoney(1, "MZN")
	if _, err := maxM.Add(one); err != ErrInt64Overflow {
		t.Fatalf("esperado ErrInt64Overflow, obtido %v", err)
	}
}

func TestPostingMACTamperAndRotation(t *testing.T) {
	kr, err := NewKeyRing("k2", map[string][]byte{
		"k1": []byte("chave-antiga-de-32-bytes-segura!"),
		"k2": []byte("chave-nova-de-32-bytes-segura!!"),
	})
	if err != nil {
		t.Fatal(err)
	}

	in1 := PostingMACInput{
		AccountID:   "11111111-1111-1111-1111-111111111111",
		JournalID:   "22222222-2222-2222-2222-222222222222",
		Direction:   "CREDIT",
		AmountCents: 5000,
		Currency:    "MZN",
		AccountSeq:  1,
		PrevHash:    make([]byte, 32),
		KeyID:       "k1",
	}
	mac1, err := kr.ComputePostingMAC(in1)
	if err != nil {
		t.Fatal(err)
	}
	if err := kr.VerifyPostingMAC(in1, mac1); err != nil {
		t.Fatalf("MAC válido rejeitado: %v", err)
	}

	// Adulteração de 1 centavo
	tampered := in1
	tampered.AmountCents = 5001
	if err := kr.VerifyPostingMAC(tampered, mac1); err != ErrTamperDetected {
		t.Fatalf("adulteração não detetada: %v", err)
	}
}

func TestSumMerkleTreeAndEd25519(t *testing.T) {
	leaves := []MerkleLeaf{
		{AccountID: "a1", PostedCents: 10000, LastHash: []byte("h1")},
		{AccountID: "a2", PostedCents: 25000, LastHash: []byte("h2")},
		{AccountID: "a3", PostedCents: 5000, LastHash: []byte("h3")},
	}
	tree, err := BuildSumMerkleTree(leaves)
	if err != nil {
		t.Fatal(err)
	}
	if tree.TotalLiabilityCents != 40000 {
		t.Fatalf("esperado total 40000, obtido %d", tree.TotalLiabilityCents)
	}

	pub, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	sig := SignMerkleRoot(priv, tree.RootHash, tree.TotalLiabilityCents)
	if !VerifyMerkleRootSignature(pub, tree.RootHash, tree.TotalLiabilityCents, sig) {
		t.Fatal("assinatura Ed25519 válida falhou")
	}
	if VerifyMerkleRootSignature(pub, tree.RootHash, tree.TotalLiabilityCents+1, sig) {
		t.Fatal("assinatura Ed25519 aceitou total adulterado")
	}

	// Prova de inclusão Merkle por folha (inclusive folha ímpar "a3")
	for _, leaf := range leaves {
		proof, err := tree.GenerateMerkleProof(leaf.AccountID)
		if err != nil {
			t.Fatalf("falha ao gerar prova para %s: %v", leaf.AccountID, err)
		}
		if err := VerifyMerkleProof(tree.RootHash, leaf, proof); err != nil {
			t.Fatalf("prova Merkle válida falhou para %s: %v", leaf.AccountID, err)
		}
		tamperedLeaf := leaf
		tamperedLeaf.PostedCents++
		if err := VerifyMerkleProof(tree.RootHash, tamperedLeaf, proof); err != ErrInvalidMerkle {
			t.Fatalf("prova Merkle aceitou saldo adulterado para %s", leaf.AccountID)
		}
	}
}
