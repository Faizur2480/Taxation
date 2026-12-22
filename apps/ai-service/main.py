"""
GCC Business Tax & Compliance Intelligence Platform
AI Orchestration Service (FastAPI + Token-Authenticated Hybrid RAG + Honest Health Checks)
"""

from fastapi import FastAPI, Header, HTTPException, Depends, Request, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator
from typing import List, Optional, Dict
import datetime
import hmac
import logging
import math
import os
import re

logger = logging.getLogger("ai_service")

VALID_JURISDICTIONS = {"AE", "SA", "QA", "BH", "OM", "KW"}
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

app = FastAPI(
    title="GCC Tax AI Orchestration Service",
    description="Isolated Python/FastAPI microservice for authenticated query classification and tenant-scoped GCC statutory retrieval.",
    version="1.2.0",
    docs_url="/docs" if os.environ.get("ENABLE_API_DOCS", "").lower() == "true" else None,
    redoc_url="/redoc" if os.environ.get("ENABLE_API_DOCS", "").lower() == "true" else None,
    openapi_url="/openapi.json" if os.environ.get("ENABLE_API_DOCS", "").lower() == "true" else None,
)

@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response

@app.exception_handler(Exception)
async def safe_exception_handler(_request: Request, _exc: Exception):
    logger.error("Unhandled AI service error")
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Internal AI service error"},
    )

INTERNAL_TOKEN = os.environ.get("AI_SERVICE_INTERNAL_TOKEN", "").strip()
# External LLM calls are disabled by default unless explicitly opted in server-side
LIVE_EXTERNAL_AI_ENABLED = os.environ.get("ALLOW_EXTERNAL_GEMINI_CALLS", "").lower() == "true"

def verify_internal_auth(
    authorization: Optional[str] = Header(None),
    x_tenant_id: Optional[str] = Header(None),
) -> str:
    if not INTERNAL_TOKEN:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI_SERVICE_INTERNAL_TOKEN is not configured on the AI service.",
        )
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Bearer internal service token.",
        )
    supplied = authorization[7:].strip()
    if not hmac.compare_digest(supplied, INTERNAL_TOKEN):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid internal service token.",
        )
    if not x_tenant_id or not re.match(r"^[a-zA-Z0-9_-]{3,64}$", x_tenant_id.strip()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Valid X-Tenant-Id header is required for tenant-isolated AI execution.",
        )
    return x_tenant_id.strip()

# Indexed multi-jurisdiction statutory corpus with honest verification tags
STATUTORY_CORPUS = [
    {
        "source_id": "SRC-AE-VAT-LAW8",
        "jurisdiction": "AE",
        "title": "UAE Federal Decree-Law No. 8 of 2017 on VAT",
        "legal_reference": "Articles 3, 45, 46, 48",
        "effective_from": "2018-01-01",
        "verification_status": "VERIFIED",
        "snippet": "UAE standard VAT is 5% on domestic taxable supplies (Art. 3), 0% on qualifying exports (Art. 45), exempt on specified supplies (Art. 46), and Reverse Charge Mechanism applies to imported services (Art. 48).",
    },
    {
        "source_id": "SRC-SA-WHT-ART68",
        "jurisdiction": "SA",
        "title": "KSA Income Tax Law Royal Decree M/1",
        "legal_reference": "Article 68 — Withholding Tax",
        "effective_from": "2004-07-30",
        "verification_status": "VERIFIED",
        "snippet": "Non-resident payments in Saudi Arabia attract 20% WHT on management fees, 15% on royalties, and 5% on technical and consulting services.",
    },
    {
        "source_id": "SRC-SA-VAT-REGS",
        "jurisdiction": "SA",
        "title": "KSA Unified VAT Implementing Regulations",
        "legal_reference": "Articles 25, 29, 32, 47",
        "effective_from": "2020-07-01",
        "verification_status": "VERIFIED",
        "snippet": "Saudi standard VAT is 15% (Art. 25) requiring ZATCA FATOORA Phase 2 UBL XML invoices. Imported services trigger 15% RCM self-accounting (Art. 47).",
    },
    {
        "source_id": "SRC-QA-LAW24-ART33",
        "jurisdiction": "QA",
        "title": "Qatar Income Tax Law No. 24 of 2018 (Pending SME Confirmation)",
        "legal_reference": "Exec. Regs Art. 33",
        "effective_from": "2019-12-12",
        "verification_status": "PENDING_LEGAL_SME_REVIEW",
        "snippet": "Provisional reference pending Qatar tax SME sign-off: 5% WHT on non-resident technical, management, consultancy services, and royalties.",
    },
    {
        "source_id": "SRC-BH-VAT-LAW48",
        "jurisdiction": "BH",
        "title": "Bahrain Decree-Law No. 48 of 2018 (Pending SME Confirmation)",
        "legal_reference": "NBR VAT Legislation",
        "effective_from": "2022-01-01",
        "verification_status": "PENDING_LEGAL_SME_REVIEW",
        "snippet": "Provisional reference pending Bahrain tax SME sign-off: standard VAT rate 10% with reverse charge on imported services; zero statutory WHT on management fees.",
    },
    {
        "source_id": "SRC-OM-VAT-RD121",
        "jurisdiction": "OM",
        "title": "Oman VAT Royal Decree 121/2020 & Income Tax RD 28/2009",
        "legal_reference": "Oman Tax Authority",
        "effective_from": "2021-04-16",
        "verification_status": "PENDING_LEGAL_SME_REVIEW",
        "snippet": "Provisional reference pending Oman tax SME sign-off: 5% standard VAT rate and 10% WHT on royalties and qualifying technical services.",
    },
    {
        "source_id": "SRC-KW-DEC3-ART37",
        "jurisdiction": "KW",
        "title": "Kuwait Income Tax Decree No. 3 of 1955",
        "legal_reference": "Article 37 — Contract Retention",
        "effective_from": "1955-01-01",
        "verification_status": "PENDING_LEGAL_SME_REVIEW",
        "snippet": "Provisional reference pending Kuwait tax SME sign-off: 5% mandatory tax retention on contract payments pending Tax Clearance Certificate; no VAT.",
    },
]

def _tokenize(text: str) -> List[str]:
    return [t for t in re.split(r"[^a-zA-Z0-9]+", text.lower()) if len(t) >= 2]

def _score_doc(query_tokens: List[str], text: str) -> float:
    if not query_tokens:
        return 0.0
    doc_tokens = _tokenize(text)
    if not doc_tokens:
        return 0.0
    q_counts: Dict[str, int] = {}
    d_counts: Dict[str, int] = {}
    for t in query_tokens:
        q_counts[t] = q_counts.get(t, 0) + 1
    for t in doc_tokens:
        d_counts[t] = d_counts.get(t, 0) + 1
    dot = sum(q_counts[t] * d_counts.get(t, 0) for t in q_counts)
    qn = math.sqrt(sum(v * v for v in q_counts.values()))
    dn = math.sqrt(sum(v * v for v in d_counts.values()))
    return round(dot / (qn * dn), 4) if qn and dn else 0.0

class QuestionClassificationRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=2000)
    jurisdiction: Optional[str] = Field("AE")

    @field_validator("jurisdiction")
    @classmethod
    def validate_jurisdiction(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return "AE"
        norm = v.strip().upper()
        if norm not in VALID_JURISDICTIONS:
            raise ValueError("Unsupported GCC jurisdiction code")
        return norm

class QuestionClassificationResponse(BaseModel):
    tenant_id: str
    intent: str
    target_jurisdiction: str
    tax_types_detected: List[str]
    is_calculation_intent: bool
    routing: str
    autonomous_filing_allowed: bool = False

class RAGSearchRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=2000)
    jurisdiction: Optional[str] = Field(None)
    effective_date: Optional[str] = Field(None)
    top_k: int = Field(5, ge=1, le=10)

    @field_validator("jurisdiction")
    @classmethod
    def validate_rag_jurisdiction(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        norm = v.strip().upper()
        if norm not in VALID_JURISDICTIONS:
            raise ValueError("Unsupported GCC jurisdiction code")
        return norm

    @field_validator("effective_date")
    @classmethod
    def validate_effective_date(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        if not ISO_DATE_RE.match(v.strip()):
            raise ValueError("effective_date must be YYYY-MM-DD")
        return v.strip()

class RAGSourceItem(BaseModel):
    source_id: str
    jurisdiction: str
    title: str
    legal_reference: str
    effective_from: str
    verification_status: str
    relevance_score: float
    snippet: str

class RAGSearchResponse(BaseModel):
    tenant_id: str
    sources: List[RAGSourceItem]
    requires_human_review: bool
    escalation_reason: Optional[str] = None
    retrieval_mode: str = "LOCAL_INDEX_COSINE"

@app.get("/health", tags=["Diagnostics"])
def health_check():
    auth_configured = bool(INTERNAL_TOKEN)
    return {
        "status": "HEALTHY" if auth_configured else "DEGRADED_UNCONFIGURED_AUTH",
        "service": "ai-orchestration-service",
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "version": "1.2.0",
        "external_ai_enabled": LIVE_EXTERNAL_AI_ENABLED,
    }

@app.get("/health/live", tags=["Diagnostics"])
def liveness():
    return {"status": "LIVE"}

@app.get("/health/ready", tags=["Diagnostics"])
def readiness():
    if not INTERNAL_TOKEN:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI_SERVICE_INTERNAL_TOKEN missing",
        )
    return {
        "status": "READY",
        "checks": {
            "internal_auth": "OK",
            "statutory_index_docs": len(STATUTORY_CORPUS),
            "pgvector": "CONFIGURED_UNVERIFIED" if os.environ.get("DATABASE_URL") else "LOCAL_FALLBACK_INDEX",
        },
    }

@app.post("/v1/classify", response_model=QuestionClassificationResponse, tags=["AI Gateway"])
def classify_question(
    req: QuestionClassificationRequest,
    tenant_id: str = Depends(verify_internal_auth),
):
    q = req.query.lower()
    is_calc = any(kw in q for kw in ["calculate", "amount", "rate", "how much", "tax due", "payable"])
    tax_types = []
    if "withholding" in q or "wht" in q:
        tax_types.append("WHT")
    if "vat" in q:
        tax_types.append("VAT")
    if "corporate" in q or "cit" in q:
        tax_types.append("CIT")
    if "transfer pricing" in q or "related party" in q:
        tax_types.append("TP")

    return QuestionClassificationResponse(
        tenant_id=tenant_id,
        intent="DETERMINISTIC_CALCULATION_TRIGGER" if is_calc else "STATUTORY_INQUIRY",
        target_jurisdiction=(req.jurisdiction or "AE").upper(),
        tax_types_detected=tax_types or ["UNSPECIFIED"],
        is_calculation_intent=is_calc,
        routing="DETERMINISTIC_RULES_ENGINE" if is_calc else "RAG_STATUTORY_RETRIEVAL",
        autonomous_filing_allowed=False,
    )

@app.post("/v1/rag/search", response_model=RAGSearchResponse, tags=["RAG Retrieval"])
def rag_search(
    req: RAGSearchRequest,
    tenant_id: str = Depends(verify_internal_auth),
):
    eff = req.effective_date or datetime.date.today().isoformat()
    jur = req.jurisdiction.upper() if req.jurisdiction else None
    q_tokens = _tokenize(req.query)

    scored = []
    for doc in STATUTORY_CORPUS:
        if jur and doc["jurisdiction"] != jur:
            continue
        if doc["effective_from"] > eff:
            continue
        score = _score_doc(q_tokens, f"{doc['title']} {doc['legal_reference']} {doc['snippet']}")
        if score > 0.0:
            scored.append(
                RAGSourceItem(
                    source_id=doc["source_id"],
                    jurisdiction=doc["jurisdiction"],
                    title=doc["title"],
                    legal_reference=doc["legal_reference"],
                    effective_from=doc["effective_from"],
                    verification_status=doc["verification_status"],
                    relevance_score=score,
                    snippet=doc["snippet"],
                )
            )

    scored.sort(key=lambda x: x.relevance_score, reverse=True)
    top_results = scored[: req.top_k]

    if not top_results:
        return RAGSearchResponse(
            tenant_id=tenant_id,
            sources=[],
            requires_human_review=True,
            escalation_reason="NO_MATCHING_SOURCE_FOR_JURISDICTION_AND_DATE",
        )

    top = top_results[0]
    needs_review = top.verification_status != "VERIFIED" or top.relevance_score < 0.25
    reason = None
    if top.verification_status != "VERIFIED":
        reason = "JURISDICTION_PENDING_LEGAL_SME_REVIEW"
    elif top.relevance_score < 0.25:
        reason = "LOW_RETRIEVAL_CONFIDENCE"

    return RAGSearchResponse(
        tenant_id=tenant_id,
        sources=top_results,
        requires_human_review=needs_review,
        escalation_reason=reason,
    )
