# Security model

This document is the contract the rest of the app must follow. If a later phase
breaks it, that phase is wrong.

## Threat model

We assume:

- The browser is trusted while unlocked.
- The server, database, and backups are **not** trusted with plaintext.
- Network observers may see traffic. HTTPS is mandatory outside localhost.
- An attacker may steal the database. They get salts, KDF params, and an
  Argon2id **auth hash** — not the encryption key and not secret plaintext.

We do **not** yet defend against a compromised client (malware, XSS, malicious
extension) or someone who already knows the master password.

## Password hash vs encryption key

These are **different** 32-byte values. Confusing them destroys zero-knowledge.

1. User types a master password. It is never stored and never sent.
2. Client: `masterMaterial = Argon2id(password, clientSalt)`.
3. Client splits that material with HKDF-SHA-256:
   - **Encryption key** = HKDF(masterMaterial, salt, `"vault-encryption-v1"`)
   - **Auth verifier** = HKDF(masterMaterial, salt, `"vault-auth-v1"`)
4. Only the auth verifier is POSTed to the API.
5. Server: `auth_hash = Argon2id(authVerifier, serverSalt)`.
6. Server stores `auth_hash`, `auth_salt`, and the public client KDF params.
   It never sees the encryption key.

| Value | Where it lives | What it is for |
|---|---|---|
| Master password | User's head | Input only |
| Encryption key | Browser RAM | Unlock vault ciphertext (Phase 3+) |
| Auth verifier | Sent once over HTTPS, then discarded | Prove the password is known |
| Auth hash + salts | Database | Verify login after a second Argon2id |

If the encryption key were stored or sent, a stolen database or a curious
admin could open the vault. The JWT only proves identity. It cannot decrypt.

## Why these primitives

**Argon2id** is memory-hard. A fast hash of a master password is GPU-cheap.

**HKDF** is the split. Same password, two unrelated keys.

**AES-256-GCM** encrypts the wrapped vault key and future secret blobs. See
[ENCRYPTION.md](./ENCRYPTION.md) for IV, auth tag, and payload format.

**Short JWT (15 minutes)** limits a stolen session token. The token is not a
key. Locking the tab drops both the JWT and the encryption key from memory.

**Lockout + rate limits** slow online guessing. They do not replace Argon2id.

## Changing the master password

`POST /auth/password` needs a valid session **and** the current auth verifier. Wrong
guesses count towards the account lockout. One transaction replaces the auth hash, the
salts and the wrapped vault key, and ends every session, so there is no half-changed state.

There are two forms:

1. **Same vault key.** Only the wrapping changes. Someone who already had the vault key,
   or the old password and an old copy of the database, can still read new data
   if they get hold of the database again.
2. **New vault key.** For when the old password may be known. The browser re-encrypts every
   secret, pending rotation and older version, opens each copy again to check it, and
   uploads the copies to `key_change_items`. The live rows stay untouched until
   `/auth/password` swaps them all in, in the same transaction.

Rules the second form depends on:

- Every write of vault ciphertext calls `holdSession` first, inside its transaction. The swap
  locks and then deletes the user's sessions, so a late save encrypted with the old key
  gets a 401 instead of landing in the new vault. **A new write path must do the same.**
- The swap is refused while any item lacks a copy of its current `revision`. Anything that
  replaces `encrypted_payload` or `pending_payload` must therefore raise `revision`.
- The server can't check that a copy was made correctly. It only sees ciphertext. The
  browser does that check before it asks for the swap.

Neither form reaches data that was already copied. Database backups still open with the
password that was in use when they were made.

## What the database stores

**`users`**: username, server auth hash, server salt, client KDF parameters,
failed-login counters. No encryption keys. No master passwords.

**`user_vault_keys` (Phase 3)**: one `EncryptedPayload` JSONB per user — the
vault key wrapped with the master-derived encryption key. The server validates
shape only; it cannot unwrap or read the vault key.

**`secrets` (Phase 6–7)**: `encrypted_payload` JSONB holds all sensitive fields.
`title`, `tags`, and `secret_type` are stored in plaintext so the server can
index and search without decryption. This is an intentional trade-off: an attacker
with the database learns what you named a secret, not the password/token inside it.
`pending_payload` holds the new value of an unfinished rotation, encrypted the same
way. `rotated_at` and `revision` are readable: the server can tell when the main
value changed and how often a secret was saved, because the browser reports it.

**`secret_versions`**: up to 25 older contents per secret, each an `EncryptedPayload`
under the same vault key, with the dates it was set and replaced. A replaced password
stays here until its version is deleted, the limit removes it, or the secret is deleted.

**`key_changes` and `key_change_items`**: copies of the vault encrypted with a new vault key,
only while a change is being prepared. They belong to one session and are deleted with it.
They need about as much room as the secrets themselves.

## Known JavaScript limitation

We cannot reliably wipe keys from RAM. Lock the vault when you step away.
