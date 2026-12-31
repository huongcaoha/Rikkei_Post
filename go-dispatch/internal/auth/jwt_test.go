package auth

import (
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const springDefaultJWTSecret = "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970"

func signTestToken(t *testing.T, key []byte, claims Claims) string {
	t.Helper()
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := tok.SignedString(key)
	if err != nil {
		t.Fatalf("failed to sign test token: %v", err)
	}
	return signed
}

func TestValidateInstantDriverToken_Base64SpringCompatibility(t *testing.T) {
	rawKey, err := base64.StdEncoding.DecodeString(springDefaultJWTSecret)
	if err != nil {
		t.Fatalf("failed to base64-decode spring default secret: %v", err)
	}

	validator := NewJWTValidator(springDefaultJWTSecret)
	token := signTestToken(t, rawKey, Claims{
		UserID:   42,
		FullName: "Nguyen Van Tai",
		Roles:    "ROLE_INSTANT_DRIVER",
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   "driver42",
			IssuedAt:  jwt.NewNumericDate(time.Now().Add(-time.Minute)),
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
		},
	})

	claims, err := validator.ValidateInstantDriverToken(token)
	if err != nil {
		t.Fatalf("expected valid token, got error: %v", err)
	}
	if claims.UserID != 42 {
		t.Errorf("expected UserID 42, got %d", claims.UserID)
	}
	if claims.Subject != "driver42" {
		t.Errorf("expected Subject driver42, got %s", claims.Subject)
	}
	if claims.FullName != "Nguyen Van Tai" {
		t.Errorf("expected FullName Nguyen Van Tai, got %s", claims.FullName)
	}
}

func TestValidateInstantDriverToken_RejectsNonDriverRole(t *testing.T) {
	rawKey, _ := base64.StdEncoding.DecodeString(springDefaultJWTSecret)
	validator := NewJWTValidator(springDefaultJWTSecret)

	token := signTestToken(t, rawKey, Claims{
		UserID:   7,
		FullName: "Merchant User",
		Roles:    "ROLE_MERCHANT",
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   "merchant7",
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
		},
	})

	_, err := validator.ValidateInstantDriverToken(token)
	if !errors.Is(err, ErrInsufficientRole) {
		t.Fatalf("expected ErrInsufficientRole, got %v", err)
	}
}

func TestValidateInstantDriverToken_RejectsExpiredAndTampered(t *testing.T) {
	rawKey, _ := base64.StdEncoding.DecodeString(springDefaultJWTSecret)
	validator := NewJWTValidator(springDefaultJWTSecret)

	expiredToken := signTestToken(t, rawKey, Claims{
		UserID: 42,
		Roles:  "ROLE_INSTANT_DRIVER",
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   "driver42",
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(-time.Minute)),
		},
	})
	if _, err := validator.ValidateInstantDriverToken(expiredToken); !errors.Is(err, ErrInvalidToken) {
		t.Errorf("expected ErrInvalidToken for expired token, got %v", err)
	}

	wrongKeyToken := signTestToken(t, []byte("different-secret-key-bytes-123456"), Claims{
		UserID: 42,
		Roles:  "ROLE_INSTANT_DRIVER",
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   "driver42",
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
		},
	})
	if _, err := validator.ValidateInstantDriverToken(wrongKeyToken); !errors.Is(err, ErrInvalidToken) {
		t.Errorf("expected ErrInvalidToken for wrong signature, got %v", err)
	}
}

func TestDecodeJWTSecret_RawFallbackWhenInvalidBase64(t *testing.T) {
	nonBase64 := "plain-raw-secret-not-base64!!!"
	decoded := DecodeJWTSecret(nonBase64)
	if string(decoded) != nonBase64 {
		t.Fatalf("expected raw fallback %q, got %q", nonBase64, string(decoded))
	}

	validator := NewJWTValidator(nonBase64)
	token := signTestToken(t, []byte(nonBase64), Claims{
		UserID: 9,
		Roles:  "ROLE_INSTANT_DRIVER",
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   "driver9",
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
		},
	})
	if _, err := validator.ValidateInstantDriverToken(token); err != nil {
		t.Fatalf("expected valid token with raw fallback secret, got %v", err)
	}
}

func TestValidateInstantDriverToken_ShortSecretSha256JavaCompatibility(t *testing.T) {
	shortSecret := "short_secret_2026"
	derived := sha256.Sum256([]byte(shortSecret))

	validator := NewJWTValidator(shortSecret)
	token := signTestToken(t, derived[:], Claims{
		UserID: 15,
		Roles:  "ROLE_INSTANT_DRIVER",
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   "driver15",
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
		},
	})
	if _, err := validator.ValidateInstantDriverToken(token); err != nil {
		t.Fatalf("expected valid token with sha256-derived key from short secret, got %v", err)
	}
}
