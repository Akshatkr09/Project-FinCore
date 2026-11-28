from fastapi.testclient import TestClient
from app.main import app
client=TestClient(app)
def test_health(): assert client.get("/health").json()["status"]=="ok"
def test_fee_requires_token(): assert client.post("/v1/fees",json={"amount":"100","rate":"0.02"}).status_code==401
def test_fee_decimal_rounding():
    r=client.post("/v1/fees",headers={"x-service-token":"local-analytics-token-change-me"},json={"amount":"10.00","rate":"0.075"})
    assert r.status_code==200 and r.json()["fee"]=="0.75"
