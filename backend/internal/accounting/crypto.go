// Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
// Software Licenciado exclusivamente para Grupo FixIT, Limitada.
// Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

package accounting

import (
	"bytes"
	"crypto/ed25519"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/binary"
	"errors"
	"fmt"
	"math/big"
)

const (
	postingDomainSep = "KESH_POSTING_V1"
	merkleLeafSep    = "KESH_MERKLE_LEAF_V1"
	merkleNodeSep    = "KESH_MERKLE_NODE_V1"
)

var (
	ErrUnknownKeyID    = errors.New("key_id desconhecido no KeyRing")
	ErrTamperDetected  = errors.New("adulteração detetada na cadeia criptográfica")
	ErrInvalidMerkle   = errors.New("prova de Merkle inválida")
)

// KeyRing gere chaves HMAC por key_id em memória (carregadas de KMS/Vault/env; nunca gravadas na BD).
type KeyRing struct {
	ActiveKeyID string
	Keys        map[string][]byte
}

func NewKeyRing(activeKeyID string, keys map[string][]byte) (*KeyRing, error) {
	if activeKeyID == "" {
		return nil, errors.New("activeKeyID obrigatório")
	}
	if len(keys[activeKeyID]) < 16 {
		return nil, fmt.Errorf("chave HMAC ativa %q ausente ou demasiado curta", activeKeyID)
	}
	copied := make(map[string][]byte, len(keys))
	for k, v := range keys {
		b := make([]byte, len(v))
		copy(b, v)
		copied[k] = b
	}
	return &KeyRing{ActiveKeyID: activeKeyID, Keys: copied}, nil
}

// PostingMACInput contém os campos canónicos assinados por HMAC-SHA256 em cada posting.
type PostingMACInput struct {
	AccountID   string
	JournalID   string
	Direction   string
	AmountCents int64
	Currency    string
	AccountSeq  int64
	PrevHash    []byte
	KeyID       string
}

func appendLPString(buf []byte, s string) []byte {
	var lenBuf [4]byte
	binary.BigEndian.PutUint32(lenBuf[:], uint32(len(s)))
	buf = append(buf, lenBuf[:]...)
	return append(buf, s...)
}

func appendLPBytes(buf []byte, b []byte) []byte {
	var lenBuf [4]byte
	binary.BigEndian.PutUint32(lenBuf[:], uint32(len(b)))
	buf = append(buf, lenBuf[:]...)
	return append(buf, b...)
}

// CanonicalPostingBytes produz serialização determinística com separação de domínio e prefixos de comprimento.
func CanonicalPostingBytes(in PostingMACInput) []byte {
	buf := make([]byte, 0, 192)
	buf = appendLPString(buf, postingDomainSep)
	buf = appendLPString(buf, in.KeyID)
	buf = appendLPBytes(buf, in.PrevHash)
	buf = appendLPString(buf, in.AccountID)
	buf = appendLPString(buf, in.JournalID)
	buf = appendLPString(buf, in.Direction)
	buf = appendLPString(buf, in.Currency)

	var numBuf [8]byte
	binary.BigEndian.PutUint64(numBuf[:], uint64(in.AmountCents))
	buf = append(buf, numBuf[:]...)
	binary.BigEndian.PutUint64(numBuf[:], uint64(in.AccountSeq))
	buf = append(buf, numBuf[:]...)
	return buf
}

// ComputePostingMAC calcula entry_hash = HMAC-SHA256(k, prev_hash || campos_canónicos).
func (kr *KeyRing) ComputePostingMAC(in PostingMACInput) ([]byte, error) {
	key, ok := kr.Keys[in.KeyID]
	if !ok {
		return nil, fmt.Errorf("%w: %s", ErrUnknownKeyID, in.KeyID)
	}
	mac := hmac.New(sha256.New, key)
	mac.Write(CanonicalPostingBytes(in))
	return mac.Sum(nil), nil
}

// VerifyPostingMAC valida em tempo constante o entry_hash esperado.
func (kr *KeyRing) VerifyPostingMAC(in PostingMACInput, expectedHash []byte) error {
	computed, err := kr.ComputePostingMAC(in)
	if err != nil {
		return err
	}
	if !hmac.Equal(computed, expectedHash) {
		return ErrTamperDetected
	}
	return nil
}

// MerkleLeaf representa uma folha (conta, saldo, último hash) na Árvore de Merkle de Somas.
type MerkleLeaf struct {
	AccountID   string
	PostedCents int64
	LastHash    []byte
}

// MerkleNode representa um nó da árvore binária com hash e soma agregada.
type MerkleNode struct {
	Level     int
	NodeIndex int
	AccountID string
	SumCents  int64
	Hash      []byte
}

// SumMerkleTree guarda a árvore completa e o total do passivo.
type SumMerkleTree struct {
	RootHash            []byte
	TotalLiabilityCents int64
	Nodes               []MerkleNode
	Levels              [][]MerkleNode
}

func hashMerkleLeaf(leaf MerkleLeaf) []byte {
	h := sha256.New()
	var buf []byte
	buf = appendLPString(buf, merkleLeafSep)
	buf = appendLPString(buf, leaf.AccountID)
	var numBuf [8]byte
	binary.BigEndian.PutUint64(numBuf[:], uint64(leaf.PostedCents))
	buf = append(buf, numBuf[:]...)
	buf = appendLPBytes(buf, leaf.LastHash)
	h.Write(buf)
	return h.Sum(nil)
}

func hashMerkleInternal(left, right MerkleNode) ([]byte, int64, error) {
	sum := new(big.Int).Add(big.NewInt(left.SumCents), big.NewInt(right.SumCents))
	if !sum.IsInt64() {
		return nil, 0, ErrInt64Overflow
	}
	s := sum.Int64()
	h := sha256.New()
	var buf []byte
	buf = appendLPString(buf, merkleNodeSep)
	buf = appendLPBytes(buf, left.Hash)
	var numBuf [8]byte
	binary.BigEndian.PutUint64(numBuf[:], uint64(left.SumCents))
	buf = append(buf, numBuf[:]...)
	buf = appendLPBytes(buf, right.Hash)
	binary.BigEndian.PutUint64(numBuf[:], uint64(right.SumCents))
	buf = append(buf, numBuf[:]...)
	h.Write(buf)
	return h.Sum(nil), s, nil
}

// BuildSumMerkleTree constrói a Árvore de Merkle de Somas para um conjunto ordenado de folhas.
func BuildSumMerkleTree(leaves []MerkleLeaf) (*SumMerkleTree, error) {
	if len(leaves) == 0 {
		empty := sha256.Sum256([]byte("KESH_MERKLE_EMPTY_V1"))
		return &SumMerkleTree{RootHash: empty[:], TotalLiabilityCents: 0}, nil
	}

	cur := make([]MerkleNode, len(leaves))
	for i, l := range leaves {
		cur[i] = MerkleNode{
			Level:     0,
			NodeIndex: i,
			AccountID: l.AccountID,
			SumCents:  l.PostedCents,
			Hash:      hashMerkleLeaf(l),
		}
	}

	var levels [][]MerkleNode
	var all []MerkleNode
	levels = append(levels, cur)
	all = append(all, cur...)

	lvl := 1
	for len(cur) > 1 {
		var next []MerkleNode
		for i := 0; i < len(cur); i += 2 {
			left := cur[i]
			right := left
			if i+1 < len(cur) {
				right = cur[i+1]
			} else {
				// Nó ímpar: duplica hash com soma 0 para não duplicar o passivo total!
				right = MerkleNode{Hash: left.Hash, SumCents: 0}
			}
			h, s, err := hashMerkleInternal(left, right)
			if err != nil {
				return nil, err
			}
			node := MerkleNode{
				Level:     lvl,
				NodeIndex: i / 2,
				SumCents:  s,
				Hash:      h,
			}
			next = append(next, node)
		}
		levels = append(levels, next)
		all = append(all, next...)
		cur = next
		lvl++
	}

	return &SumMerkleTree{
		RootHash:            cur[0].Hash,
		TotalLiabilityCents: cur[0].SumCents,
		Nodes:               all,
		Levels:              levels,
	}, nil
}

// SignMerkleRoot assina a raiz + total de passivos com Ed25519 para ancoragem externa (WORM).
func SignMerkleRoot(priv ed25519.PrivateKey, rootHash []byte, totalLiabilityCents int64) []byte {
	msg := make([]byte, 0, 48)
	msg = append(msg, rootHash...)
	var numBuf [8]byte
	binary.BigEndian.PutUint64(numBuf[:], uint64(totalLiabilityCents))
	msg = append(msg, numBuf[:]...)
	return ed25519.Sign(priv, msg)
}

// VerifyMerkleRootSignature verifica a assinatura Ed25519 da raiz ancorada.
func VerifyMerkleRootSignature(pub ed25519.PublicKey, rootHash []byte, totalLiabilityCents int64, sig []byte) bool {
	msg := make([]byte, 0, 48)
	msg = append(msg, rootHash...)
	var numBuf [8]byte
	binary.BigEndian.PutUint64(numBuf[:], uint64(totalLiabilityCents))
	msg = append(msg, numBuf[:]...)
	return ed25519.Verify(pub, msg, sig)
}

// MerkleProofStep representa um irmão na prova de inclusão da Árvore de Merkle de Somas.
type MerkleProofStep struct {
	SiblingHash []byte
	SiblingSum  int64
	IsLeft      bool // true se o irmão está à esquerda do nó atual
}

// GenerateMerkleProof gera a prova de inclusão de uma conta na Árvore de Merkle de Somas.
func (t *SumMerkleTree) GenerateMerkleProof(accountID string) ([]MerkleProofStep, error) {
	if len(t.Levels) == 0 {
		return nil, ErrInvalidMerkle
	}
	idx := -1
	for i, n := range t.Levels[0] {
		if n.AccountID == accountID {
			idx = i
			break
		}
	}
	if idx < 0 {
		return nil, fmt.Errorf("%w: conta %s não encontrada na árvore", ErrInvalidMerkle, accountID)
	}

	proof := make([]MerkleProofStep, 0, len(t.Levels)-1)
	for lvl := 0; lvl < len(t.Levels)-1; lvl++ {
		nodes := t.Levels[lvl]
		if idx%2 == 0 {
			// Irmão à direita
			if idx+1 < len(nodes) {
				proof = append(proof, MerkleProofStep{
					SiblingHash: nodes[idx+1].Hash,
					SiblingSum:  nodes[idx+1].SumCents,
					IsLeft:      false,
				})
			} else {
				proof = append(proof, MerkleProofStep{
					SiblingHash: nodes[idx].Hash,
					SiblingSum:  0,
					IsLeft:      false,
				})
			}
		} else {
			// Irmão à esquerda
			proof = append(proof, MerkleProofStep{
				SiblingHash: nodes[idx-1].Hash,
				SiblingSum:  nodes[idx-1].SumCents,
				IsLeft:      true,
			})
		}
		idx /= 2
	}
	return proof, nil
}

// VerifyMerkleProof valida que uma folha pertence à raiz ancorada e contribui com o seu saldo.
func VerifyMerkleProof(rootHash []byte, leaf MerkleLeaf, proof []MerkleProofStep) error {
	curHash := hashMerkleLeaf(leaf)
	curSum := leaf.PostedCents
	for _, step := range proof {
		var left, right MerkleNode
		if step.IsLeft {
			left = MerkleNode{Hash: step.SiblingHash, SumCents: step.SiblingSum}
			right = MerkleNode{Hash: curHash, SumCents: curSum}
		} else {
			left = MerkleNode{Hash: curHash, SumCents: curSum}
			right = MerkleNode{Hash: step.SiblingHash, SumCents: step.SiblingSum}
		}
		h, s, err := hashMerkleInternal(left, right)
		if err != nil {
			return err
		}
		curHash = h
		curSum = s
	}
	if !bytes.Equal(curHash, rootHash) {
		return ErrInvalidMerkle
	}
	return nil
}
