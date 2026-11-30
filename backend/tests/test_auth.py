from conftest import PASSWORD, register


def test_register_login_me(client):
    headers = register(client)
    me = client.get("/api/v1/auth/me", headers=headers).json()
    assert me["email"] == "analyst@example.org" and me["role"] == "admin"  # first account administers the install
    r = client.post("/api/v1/auth/login", json={"email": "ANALYST@example.org", "password": PASSWORD})
    assert r.status_code == 200 and r.json()["user"]["id"] == me["id"]
    assert "password" not in str(r.json()).lower().replace("password_hash", "")


def test_second_account_is_analyst_and_duplicate_rejected(client):
    register(client)
    h2 = register(client, "second@example.org", "Second")
    assert client.get("/api/v1/auth/me", headers=h2).json()["role"] == "analyst"
    r = client.post("/api/v1/auth/register", json={"email": "second@example.org", "full_name": "X", "password": PASSWORD})
    assert r.status_code == 409


def test_wrong_password_and_unknown_email_look_the_same(client):
    register(client)
    a = client.post("/api/v1/auth/login", json={"email": "analyst@example.org", "password": "wrong-password-1"})
    b = client.post("/api/v1/auth/login", json={"email": "nobody@example.org", "password": "wrong-password-1"})
    assert a.status_code == b.status_code == 401 and a.json() == b.json()


def test_weak_password_and_bad_email_rejected(client):
    assert client.post("/api/v1/auth/register", json={"email": "a@example.org", "full_name": "A", "password": "short"}).status_code == 422
    assert client.post("/api/v1/auth/register", json={"email": "not-an-email", "full_name": "A", "password": PASSWORD}).status_code == 422


def test_protected_routes_need_a_valid_token(client):
    for path in ("/api/v1/auth/me", "/api/v1/analysis/history", "/api/v1/reports", "/api/v1/dashboard/overview", "/api/v1/models/performance"):
        assert client.get(path).status_code == 401
        assert client.get(path, headers={"Authorization": "Bearer not-a-token"}).status_code == 401


def test_profile_update_and_password_change(client, auth):
    r = client.patch("/api/v1/auth/me", json={"full_name": "  New Name ", "organisation": "GD Goenka University"}, headers=auth)
    assert r.status_code == 200 and r.json()["full_name"] == "New Name"
    assert client.post("/api/v1/auth/password", json={"current_password": "nope-nope-nope", "new_password": "another-long-password"}, headers=auth).status_code == 400
    assert client.post("/api/v1/auth/password", json={"current_password": PASSWORD, "new_password": "another-long-password"}, headers=auth).status_code == 204
    assert client.post("/api/v1/auth/login", json={"email": "analyst@example.org", "password": "another-long-password"}).status_code == 200


def test_auth_rate_limit(client, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "rate_limit_auth_per_minute", 3)
    codes = [client.post("/api/v1/auth/login", json={"email": "x@example.org", "password": "whatever-123"}).status_code for _ in range(5)]
    assert codes[:3] == [401, 401, 401] and codes[3:] == [429, 429]
