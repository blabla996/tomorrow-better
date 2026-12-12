import os
import tempfile
from pathlib import Path

# Use a throwaway database and plain-http cookies BEFORE the app is imported.
_tmp_dir = Path(tempfile.mkdtemp(prefix="mejorate-tests-"))
os.environ["DATABASE_URL"] = f"sqlite:///{(_tmp_dir / 'test.db').as_posix()}"
os.environ["COOKIE_SECURE"] = "false"
os.environ["DEMO_WEATHER"] = "true"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlmodel import SQLModel  # noqa: E402

from app.db import engine, init_db  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(autouse=True)
def fresh_db():
    SQLModel.metadata.drop_all(engine)
    init_db()
    yield


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


def register(client: TestClient, email: str = "ana@example.com", consents: tuple = ("essential",)):
    response = client.post("/api/v1/auth/register", json={"email": email, "password": "secreto123"})
    assert response.status_code == 201, response.text
    for scope in consents:
        assert client.put(f"/api/v1/consents/{scope}", json={"granted": True}).status_code == 200
    return response.json()["id"]
