"""Provider error type carrying a user-safe message and HTTP status."""


class ProviderError(Exception):
    def __init__(self, message, status=502):
        super().__init__(message)
        self.message = message
        self.status = status
