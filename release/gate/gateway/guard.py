"""Independent outbound controls and ephemeral request mappings."""

import hmac
import re
import secrets
import unicodedata
from collections.abc import Mapping

from cryptography.hazmat.primitives.ciphers.aead import AESGCM


class Vault(Mapping):
    def __init__(self):
        self.box = AESGCM(AESGCM.generate_key(bit_length=256))
        self.index_key = secrets.token_bytes(32)
        self.entries = {}

    def index(self, kind, value):
        return hmac.digest(self.index_key, (kind + "\0" + value).encode(), "sha256")

    def seal(self, alias, value):
        nonce = secrets.token_bytes(12)
        self.entries[alias] = (
            nonce,
            self.box.encrypt(nonce, value.encode(), alias.encode()),
        )

    def __getitem__(self, alias):
        nonce, body = self.entries[alias]
        return self.box.decrypt(nonce, body, alias.encode()).decode()

    def __iter__(self):
        return iter(self.entries)

    def __len__(self):
        return len(self.entries)

    def clear(self):
        self.entries.clear()
        self.box = self.index_key = None


class GuardBlock(ValueError):
    pass


# A second implementation, independent of Gate's learned decisions and font.
RESIDUAL = re.compile(
    r"[\w.+-]{1,128}@[\w.-]{1,255}\.[A-Za-z]{2,}|\bSA(?:[ -]?\d){22}\b|"
    r"(?<!\d)(?:\+?966[ -]?5|05)(?:[ -]?\d){8}(?!\d)|"
    r"\b(?:bearer\s+[\w.-]{8,}|sk-[a-z0-9_-]{12,})",
    re.IGNORECASE,
)


def normalize(text):
    return "".join(
        c
        for c in unicodedata.normalize("NFKC", text).casefold()
        if unicodedata.category(c) != "Cf"
    )


def check(messages, settings, aliases, deny_only=False):
    values = [normalize(m) for m in messages]
    protected = "\n".join(values)
    combined = "".join(values)
    if not deny_only and (RESIDUAL.search(protected) or RESIDUAL.search(combined)):
        raise GuardBlock()
    forbidden = [normalize(v) for v in settings.get("deny", [])]
    if any(v and (v in protected or v in combined) for v in forbidden):
        raise GuardBlock()
    if any(len(v) >= 4 and normalize(v) in protected for v in aliases.values()):
        raise GuardBlock()
