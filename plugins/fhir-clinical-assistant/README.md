# FHIR Clinical Assistant Plugin (MCP-Powered)

Connect AI agents (Claude, ChatGPT, and other MCP-compatible clients) to any **HL7 FHIR R4** server using the **Model Context Protocol (MCP)**. This plugin pairs clinical agent instructions (`SKILL.md`) with a remote FHIR MCP connector so clinicians, developers, and patients can securely query, summarize, and understand health records in natural language.

---

## Features

* **Structured Patient Summaries:** Aggregate demographics, active conditions, allergies, medications, and recent encounters into a clear clinical overview.
* **Lab & Vital Analysis:** Query `Observation` and `DiagnosticReport` resources, format results into readable tables with units and reference ranges, and highlight trends over time.
* **Medication Reviews:** Inspect active `MedicationRequest` records, dosages, and routes.
* **Dual-Audience Communication:** Automatically adapts between concise clinical terminology for providers and plain-language explanations for patients.
* **Secure MCP Architecture:** All FHIR API calls run through an authenticated MCP server (compatible with `wso2/fhir-mcp-server` or custom FastMCP servers) using OAuth 2.1 / SMART on FHIR.

---

## Supported Use Cases

| Audience | Use Cases | Auth Model |
| :--- | :--- | :--- |
| **Enterprise (Clinicians & Payers)** | Pre-visit chart summaries, natural-language FHIR queries, care coordination, and prior authorization checks. | Self-hosted VPC / SMART EHR Launch or Backend Services |
| **Individuals (Patients & Caregivers)** | Reviewing personal records across clinics, translating lab results into plain language, and preparing for specialist visits. | Cloud-hosted / SMART on FHIR Patient Access OAuth |

---

## Architecture Overview

1. **AI Client (Claude / ChatGPT):** Loads the plugin's `SKILL.md` instructions and connects to the remote MCP server.
2. **Remote FHIR MCP Server:** Exposes FHIR R4 tools over **Streamable HTTP**, handles OAuth 2.1 / SMART on FHIR authentication, and stores encrypted tokens on the backend.
3. **FHIR R4 Server (EHR / Payer / HAPI / WSO2):** Serves the underlying clinical resources.

> **Security Boundary:** OAuth access tokens and refresh tokens are never exposed to the LLM context or prompt. The MCP server injects bearer tokens server-side right before calling the FHIR API.

---

## Repository Structure

```text
fhir-agent-plugin/
├── README.md           # Project overview and setup guide
├── SKILL.md            # Agent instructions, clinical formatting, and safety rules
├── manifest.json       # Plugin metadata and MCP connector configuration
└── docs/               # Optional FHIR resource mapping & OAuth setup guides