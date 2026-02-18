"""Cerebras Cloud SDK client wrapper.

Handles connection, retry logic, token tracking, model selection,
streaming, and graceful error handling. Designed to be the single
gateway between PINGER and the Cerebras inference API.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Iterator

import cerebras.cloud.sdk as cerebras_sdk
from cerebras.cloud.sdk import Cerebras

from pinger.utils.config import get_config_value


# ── Available Models ───────────────────────────────────
# Ordered by capability (best first)
MODELS = {
    "gpt-oss-120b": {"name": "GPT OSS 120B", "params": "120B", "speed": "~3000 tok/s", "tier": "flagship"},
    "llama-3.3-70b": {"name": "Llama 3.3 70B", "params": "70B", "speed": "~2100 tok/s", "tier": "strong"},
    "qwen-3-32b": {"name": "Qwen 3 32B", "params": "32B", "speed": "~2600 tok/s", "tier": "balanced"},
    "llama3.1-8b": {"name": "Llama 3.1 8B", "params": "8B", "speed": "~2200 tok/s", "tier": "fast"},
}

DEFAULT_MODEL = "llama-3.3-70b"
FAST_MODEL = "llama3.1-8b"


# ── Token Tracking ─────────────────────────────────────

@dataclass
class TokenUsage:
    """Track cumulative token usage across all LLM calls."""

    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0
    total_calls: int = 0
    total_time_ms: float = 0.0
    errors: int = 0
    calls: list[dict] = field(default_factory=list)

    def record(self, prompt: int, completion: int, time_ms: float, model: str, purpose: str) -> None:
        """Record a single API call's usage."""
        self.prompt_tokens += prompt
        self.completion_tokens += completion
        self.total_tokens += prompt + completion
        self.total_calls += 1
        self.total_time_ms += time_ms
        self.calls.append({
            "model": model,
            "purpose": purpose,
            "prompt_tokens": prompt,
            "completion_tokens": completion,
            "time_ms": round(time_ms, 1),
        })

    def record_error(self) -> None:
        self.errors += 1

    @property
    def avg_time_ms(self) -> float:
        return self.total_time_ms / self.total_calls if self.total_calls else 0


# ── Errors ─────────────────────────────────────────────

class LLMError(Exception):
    """Base error for LLM operations."""


class LLMAuthError(LLMError):
    """API key is missing or invalid."""


class LLMRateLimitError(LLMError):
    """Rate limited by the API."""


class LLMConnectionError(LLMError):
    """Cannot reach the Cerebras API."""


# ── Client ─────────────────────────────────────────────

class CerebrasClient:
    """Wrapper around the Cerebras Cloud SDK.

    Handles:
    - API key loading from PINGER config
    - Model selection with fallback chain
    - Token usage tracking
    - Retry on transient errors
    - Streaming support
    - Graceful error handling
    """

    def __init__(
        self,
        api_key: str | None = None,
        model: str = DEFAULT_MODEL,
        max_retries: int = 2,
        timeout: float = 60.0,
    ) -> None:
        self.api_key = api_key or get_config_value("cerebras-key")
        if not self.api_key:
            raise LLMAuthError(
                "No Cerebras API key configured. "
                "Run: pinger config set cerebras-key <your-key>"
            )

        self.model = model
        self.max_retries = max_retries
        self.timeout = timeout
        self.usage = TokenUsage()

        # Initialize the SDK client
        self._client = Cerebras(
            api_key=self.api_key,
            max_retries=max_retries,
            timeout=timeout,
            warm_tcp_connection=True,
        )

    def chat(
        self,
        messages: list[dict[str, str]],
        *,
        model: str | None = None,
        max_tokens: int = 1024,
        temperature: float = 0.3,
        purpose: str = "general",
    ) -> str:
        """Send a chat completion request and return the text response.

        Args:
            messages: List of {"role": ..., "content": ...} dicts
            model: Override the default model
            max_tokens: Maximum completion tokens
            temperature: Sampling temperature (0-1.5)
            purpose: Label for token tracking

        Returns:
            The assistant's response text

        Raises:
            LLMAuthError: Invalid API key
            LLMRateLimitError: Rate limited
            LLMConnectionError: Cannot reach API
            LLMError: Other API errors
        """
        use_model = model or self.model
        start = time.perf_counter()

        try:
            response = self._client.chat.completions.create(
                model=use_model,
                messages=messages,
                max_completion_tokens=max_tokens,
                temperature=temperature,
            )

            elapsed_ms = (time.perf_counter() - start) * 1000

            # Extract content
            content = response.choices[0].message.content or ""

            # Track usage
            if response.usage:
                self.usage.record(
                    prompt=response.usage.prompt_tokens,
                    completion=response.usage.completion_tokens,
                    time_ms=elapsed_ms,
                    model=use_model,
                    purpose=purpose,
                )

            return content.strip()

        except cerebras_sdk.AuthenticationError:
            self.usage.record_error()
            raise LLMAuthError("Invalid Cerebras API key. Check your key and try again.")
        except cerebras_sdk.RateLimitError:
            self.usage.record_error()
            raise LLMRateLimitError("Cerebras API rate limit reached. Try again later.")
        except cerebras_sdk.APIConnectionError as e:
            self.usage.record_error()
            raise LLMConnectionError(f"Cannot reach Cerebras API: {e}")
        except cerebras_sdk.APIStatusError as e:
            self.usage.record_error()
            raise LLMError(f"Cerebras API error ({e.status_code}): {e}")
        except Exception as e:
            self.usage.record_error()
            raise LLMError(f"Unexpected LLM error: {e}")

    def chat_stream(
        self,
        messages: list[dict[str, str]],
        *,
        model: str | None = None,
        max_tokens: int = 1024,
        temperature: float = 0.3,
        purpose: str = "general",
    ) -> Iterator[str]:
        """Stream a chat completion, yielding text chunks.

        Yields individual text deltas as they arrive.
        Usage is tracked from the final chunk.
        """
        use_model = model or self.model
        start = time.perf_counter()

        try:
            stream = self._client.chat.completions.create(
                model=use_model,
                messages=messages,
                max_completion_tokens=max_tokens,
                temperature=temperature,
                stream=True,
            )

            for chunk in stream:
                delta = chunk.choices[0].delta.content or ""
                if delta:
                    yield delta

                # The final chunk has usage info
                if chunk.usage:
                    elapsed_ms = (time.perf_counter() - start) * 1000
                    self.usage.record(
                        prompt=chunk.usage.prompt_tokens,
                        completion=chunk.usage.completion_tokens,
                        time_ms=elapsed_ms,
                        model=use_model,
                        purpose=purpose,
                    )

        except cerebras_sdk.AuthenticationError:
            self.usage.record_error()
            raise LLMAuthError("Invalid Cerebras API key.")
        except cerebras_sdk.RateLimitError:
            self.usage.record_error()
            raise LLMRateLimitError("Rate limited.")
        except cerebras_sdk.APIConnectionError as e:
            self.usage.record_error()
            raise LLMConnectionError(f"Cannot reach API: {e}")
        except Exception as e:
            self.usage.record_error()
            raise LLMError(f"Stream error: {e}")

    def validate_key(self) -> bool:
        """Quick check if the API key is valid by making a tiny request."""
        try:
            self.chat(
                messages=[{"role": "user", "content": "hi"}],
                max_tokens=1,
                model=FAST_MODEL,
                purpose="key_validation",
            )
            return True
        except LLMError:
            return False

    @property
    def model_info(self) -> dict:
        """Get info about the current model."""
        return MODELS.get(self.model, {"name": self.model, "params": "?", "speed": "?", "tier": "?"})

    def __repr__(self) -> str:
        info = self.model_info
        return f"CerebrasClient(model={self.model!r}, tier={info['tier']!r})"
