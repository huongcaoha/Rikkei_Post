package auth

import (
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"strings"

	"github.com/golang-jwt/jwt/v5"
)

const RoleInstantDriver = "ROLE_INSTANT_DRIVER"

var (
	ErrMissingToken        = errors.New("missing authentication token")
	ErrInvalidToken        = errors.New("invalid or expired authentication token")
	ErrInsufficientRole    = errors.New("missing required ROLE_INSTANT_DRIVER role")
	ErrMissingDriverUserID = errors.New("token missing valid userId claim")
)

type Claims struct {
	UserID   int64  `json:"userId"`
	FullName string `json:"fullName"`
	Roles    string `json:"roles"`
	jwt.RegisteredClaims
}

func (c *Claims) HasRole(role string) bool {
	for _, r := range strings.Split(c.Roles, ",") {
		if strings.EqualFold(strings.TrimSpace(r), role) {
			return true
		}
	}
	return false
}

// DecodeJWTSecret matches Spring Boot JwtTokenProvider.java:
// Decoders.BASE64.decode(jwtSecret), falling back to raw bytes only if invalid Base64.
func DecodeJWTSecret(secret string) []byte {
	trimmed := strings.TrimSpace(secret)
	if decoded, err := base64.StdEncoding.DecodeString(trimmed); err == nil && len(decoded) > 0 {
		return decoded
	}
	return []byte(trimmed)
}

type JWTValidator struct {
	signingKey    []byte
	derivedKey    []byte
	hasDerivedKey bool
}

func NewJWTValidator(secret string) *JWTValidator {
	primary := DecodeJWTSecret(secret)
	v := &JWTValidator{
		signingKey: primary,
	}
	if len(primary) < 32 {
		sum := sha256.Sum256(primary)
		v.derivedKey = sum[:]
		v.hasDerivedKey = true
	}
	return v
}

func (v *JWTValidator) ParseAndValidate(tokenString string) (*Claims, error) {
	tokenString = strings.TrimSpace(tokenString)
	if tokenString == "" {
		return nil, ErrMissingToken
	}

	claims, err := parseClaimsWithKey(tokenString, v.signingKey)
	if err != nil && v.hasDerivedKey {
		if derivedClaims, derivedErr := parseClaimsWithKey(tokenString, v.derivedKey); derivedErr == nil {
			claims, err = derivedClaims, nil
		}
	}
	if err != nil {
		return nil, err
	}
	return claims, nil
}

func parseClaimsWithKey(tokenString string, key []byte) (*Claims, error) {
	claims := &Claims{}
	token, err := jwt.ParseWithClaims(tokenString, claims, func(token *jwt.Token) (any, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", token.Header["alg"])
		}
		if token.Method.Alg() != jwt.SigningMethodHS256.Alg() {
			return nil, fmt.Errorf("unexpected HMAC algorithm: %s", token.Method.Alg())
		}
		return key, nil
	})
	if err != nil || !token.Valid {
		return nil, ErrInvalidToken
	}
	if claims.UserID <= 0 {
		return nil, ErrMissingDriverUserID
	}
	return claims, nil
}

func (v *JWTValidator) ValidateInstantDriverToken(tokenString string) (*Claims, error) {
	claims, err := v.ParseAndValidate(tokenString)
	if err != nil {
		return nil, err
	}
	if !claims.HasRole(RoleInstantDriver) {
		return nil, ErrInsufficientRole
	}
	return claims, nil
}
