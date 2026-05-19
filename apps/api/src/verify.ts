// BaseScan / Etherscan v2 source verification for each newly created
// BasefunToken. We POST a Standard JSON Input snapshot generated via
//   forge verify-contract --show-standard-json-input src/BasefunToken.sol:BasefunToken
// and poll the returned guid until BaseScan reports verified.
//
// Safe to call multiple times — Etherscan rejects duplicate submissions for
// already-verified contracts with a clear status string that we treat as success.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { encodeAbiParameters, parseAbiParameters, type Address } from "viem";

const ETHERSCAN_API = "https://api.etherscan.io/v2/api?chainid=8453";

// Lazily load the JSON so the indexer doesn't pay the disk read for non-verify
// ticks. The file is checked into apps/api/src/verify/ — see scripts/refresh-stdjson.
let stdJsonCache: string | null = null;
function getStandardJson(): string {
  if (stdJsonCache) return stdJsonCache;
  const here = dirname(fileURLToPath(import.meta.url));
  const path = join(here, "verify", "BasefunToken.stdjson.json");
  stdJsonCache = readFileSync(path, "utf8");
  return stdJsonCache;
}

/** ABI-encodes BasefunToken's constructor args from the indexed token row. */
function encodeConstructor(args: {
  name: string;
  symbol: string;
  imageURI: string;
  description: string;
  socials: string;
  supply: bigint;
  curve: Address;
}): string {
  const encoded = encodeAbiParameters(
    parseAbiParameters("string, string, string, string, string, uint256, address"),
    [args.name, args.symbol, args.imageURI, args.description, args.socials, args.supply, args.curve],
  );
  return encoded.startsWith("0x") ? encoded.slice(2) : encoded;
}

/** Submit + poll BaseScan verification for one BasefunToken. */
export async function verifyBasefunToken(opts: {
  address: Address;
  name: string;
  symbol: string;
  imageURI: string;
  description: string;
  socials: string;
  curve: Address;
}): Promise<{ status: "verified" | "already" | "pending" | "failed"; message: string }> {
  const apiKey = process.env.ETHERSCAN_API_KEY;
  if (!apiKey) {
    return { status: "failed", message: "ETHERSCAN_API_KEY not set" };
  }

  // Constructor arg = (name, symbol, image, description, socials, supply, curve).
  // BasefunToken hard-codes 1B total supply via the curve; we re-derive it here.
  const TOTAL_SUPPLY = 1_000_000_000n * 10n ** 18n;
  const constructorArgs = encodeConstructor({
    ...opts,
    supply: TOTAL_SUPPLY,
  });

  const sourceCode = getStandardJson();

  // Step 1: submit verification request.
  const submitBody = new URLSearchParams({
    apikey: apiKey,
    module: "contract",
    action: "verifysourcecode",
    contractaddress: opts.address,
    sourceCode,
    codeformat: "solidity-standard-json-input",
    contractname: "src/BasefunToken.sol:BasefunToken",
    compilerversion: "v0.8.24+commit.e11b9ed9",
    optimizationUsed: "1",
    runs: "1",
    constructorArguements: constructorArgs,
  });

  const submitRes = await fetch(ETHERSCAN_API, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: submitBody.toString(),
  });
  const submitJson = (await submitRes.json()) as { status: string; message: string; result: string };

  if (submitJson.status !== "1") {
    // Etherscan returns "Contract source code already verified" with status=0 — treat as success.
    if (/already verified/i.test(submitJson.result)) {
      return { status: "already", message: submitJson.result };
    }
    return { status: "failed", message: `submit: ${submitJson.message} — ${submitJson.result}` };
  }

  const guid = submitJson.result;

  // Step 2: poll the guid up to ~90s. Etherscan usually verifies within 15-30s.
  for (let i = 0; i < 18; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const checkRes = await fetch(
      `${ETHERSCAN_API}&module=contract&action=checkverifystatus&guid=${guid}&apikey=${apiKey}`,
    );
    const checkJson = (await checkRes.json()) as {
      status: string; message: string; result: string;
    };
    if (checkJson.status === "1" && /pass/i.test(checkJson.result)) {
      return { status: "verified", message: checkJson.result };
    }
    if (/already verified/i.test(checkJson.result)) {
      return { status: "already", message: checkJson.result };
    }
    if (/fail/i.test(checkJson.result)) {
      return { status: "failed", message: checkJson.result };
    }
    // else still "Pending in queue" — keep polling
  }
  return { status: "pending", message: "still pending after 90s" };
}
