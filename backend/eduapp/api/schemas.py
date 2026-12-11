"""Request bodies for the public REST API."""

import uuid
from typing import Literal

from pydantic import BaseModel, Field


class SessionInput(BaseModel):
    collection_id: str


class MessageInput(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    answer_language: Literal['auto', 'bn', 'en'] = 'auto'
    client_message_id: uuid.UUID


class SavedInput(BaseModel):
    enabled: bool


class FeedbackInput(BaseModel):
    rating: Literal['helpful', 'incorrect']


class StudioInput(BaseModel):
    book_id: str
    lesson_id: str = Field(pattern=r'^L\d{2,3}$')
    language: Literal['bn', 'en'] = 'bn'
