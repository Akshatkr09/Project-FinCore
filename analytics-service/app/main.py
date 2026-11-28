import os
from decimal import Decimal, ROUND_HALF_UP
from collections import defaultdict
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
app=FastAPI(title="FinCore Risk & Finance Analytics",version="1.0.0")
TOKEN=os.getenv("PYTHON_SERVICE_TOKEN","local-analytics-token-change-me")
def auth(value:str|None):
    if value!=TOKEN: raise HTTPException(status_code=401,detail="Invalid service token")
class AmountRequest(BaseModel): amount:Decimal=Field(gt=0); rate:Decimal=Field(ge=0,le=1)
class Transaction(BaseModel): transaction_id:str; customer_id:str; amount:Decimal=Field(gt=0); occurred_at:int=Field(ge=0)
class RiskRequest(BaseModel): transactions:list[Transaction]
@app.get("/health")
def health(): return {"status":"ok","service":"fincore-analytics"}
@app.get("/ready")
def ready(): return {"ready":True}
@app.post("/v1/fees")
def calculate_fee(body:AmountRequest,x_service_token:str|None=Header(default=None)):
    auth(x_service_token); fee=(body.amount*body.rate).quantize(Decimal("0.01"),rounding=ROUND_HALF_UP)
    return {"amount":str(body.amount),"rate":str(body.rate),"fee":str(fee),"total":str((body.amount+fee).quantize(Decimal("0.01")))}
@app.post("/v1/risk/velocity")
def velocity(body:RiskRequest,x_service_token:str|None=Header(default=None)):
    auth(x_service_token); totals=defaultdict(lambda:{"count":0,"amount":Decimal("0")})
    for tx in body.transactions:
        totals[tx.customer_id]["count"]+=1;totals[tx.customer_id]["amount"]+=tx.amount
    alerts=[]
    for customer,stats in totals.items():
        if stats["count"]>=5 or stats["amount"]>=Decimal("50000"):
            alerts.append({"customer_id":customer,"transaction_count":stats["count"],"total_amount":str(stats["amount"]),"reason":"HIGH_VELOCITY_OR_VALUE","decision_support_only":True})
    return {"alerts":alerts,"evaluated_customers":len(totals),"disclaimer":"Risk indicators are decision support, not proof of fraud."}
