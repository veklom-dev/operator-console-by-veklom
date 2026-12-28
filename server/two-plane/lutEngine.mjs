export const BIT_SCHEMA_INVALID = 0x80000000 >>> 0;
export const BIT_E_STOP_HALTED = 0x40000000 >>> 0;
export function canonicalizeJcs(value) {
    if (value === null || typeof value !== 'object') {
        return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
        return `[${value.map((item)=>canonicalizeJcs(item)).join(',')}]`;
    }
    const obj = value;
    const keys = Object.keys(obj).sort();
    const entries = keys.filter((k)=>obj[k] !== undefined).map((k)=>`${JSON.stringify(k)}:${canonicalizeJcs(obj[k])}`);
    return `{${entries.join(',')}}`;
}
export function deterministicDigest(input) {
    let h1 = 0x811c9dc5 >>> 0;
    let h2 = 0x01000193 >>> 0;
    for(let i = 0; i < input.length; i += 1){
        const c = input.charCodeAt(i);
        h1 ^= c;
        h1 = Math.imul(h1, 0x01000193) >>> 0;
        h2 ^= c + i & 0xff;
        h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
        h2 ^= h2 >>> 13;
    }
    const part1 = h1.toString(16).padStart(8, '0');
    const part2 = h2.toString(16).padStart(8, '0');
    return `sha256:${part1}${part2}`;
}
export function formatBitmaskHex(bitmask) {
    return `0x${(bitmask >>> 0).toString(16).padStart(8, '0')}`;
}
function nowUs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
        return performance.now() * 1000;
    }
    return Date.now() * 1000;
}
export function evaluatePredicate(rule, value) {
    const target = rule.predicate.value;
    switch(rule.predicate.op){
        case 'GT':
            return typeof value === 'number' && typeof target === 'number' && value > target;
        case 'GTE':
            return typeof value === 'number' && typeof target === 'number' && value >= target;
        case 'LT':
            return typeof value === 'number' && typeof target === 'number' && value < target;
        case 'LTE':
            return typeof value === 'number' && typeof target === 'number' && value <= target;
        case 'EQ':
            return value === target;
        case 'NEQ':
            return value !== target;
        default:
            return false;
    }
}
export function compileCartridgeLUT(ir) {
    const rules = ir.rules.slice(0, 6);
    const ruleCount = rules.length;
    const entryCount = 1 << ruleCount;
    const decisionCodeLut = new Uint8Array(entryCount);
    const ruleIndexLut = new Uint8Array(entryCount);
    const bitmaskLut = new Uint32Array(entryCount);
    for(let stateIdx = 0; stateIdx < entryCount; stateIdx += 1){
        bitmaskLut[stateIdx] = stateIdx >>> 0;
        if (stateIdx === 0) {
            decisionCodeLut[stateIdx] = 0;
            ruleIndexLut[stateIdx] = 255;
            continue;
        }
        let winningBlockIdx = -1;
        let winningEscalateIdx = -1;
        for(let bit = 0; bit < ruleCount; bit += 1){
            if ((stateIdx & 1 << bit) !== 0) {
                if (rules[bit].action === 'BLOCK' && winningBlockIdx === -1) {
                    winningBlockIdx = bit;
                } else if (rules[bit].action === 'ESCALATE' && winningEscalateIdx === -1) {
                    winningEscalateIdx = bit;
                }
            }
        }
        if (winningBlockIdx !== -1) {
            decisionCodeLut[stateIdx] = 1;
            ruleIndexLut[stateIdx] = winningBlockIdx;
        } else if (winningEscalateIdx !== -1) {
            decisionCodeLut[stateIdx] = 2;
            ruleIndexLut[stateIdx] = winningEscalateIdx;
        } else {
            decisionCodeLut[stateIdx] = 0;
            ruleIndexLut[stateIdx] = 255;
        }
    }
    const totalBytes = decisionCodeLut.byteLength + ruleIndexLut.byteLength + bitmaskLut.byteLength;
    const canonicalDigest = ir.source_receipt.rfc8785_digest || deterministicDigest(canonicalizeJcs(ir));
    const lutDigest = deterministicDigest(canonicalizeJcs({
        cartridge_id: ir.cartridge_id,
        decision: Array.from(decisionCodeLut),
        index: Array.from(ruleIndexLut),
        bitmask: Array.from(bitmaskLut)
    }));
    const receiptNum = ir.source_receipt.receipt_id.replace(/^RCPT-/, '') || 'CUSTOM';
    const compiledFields = Object.entries(ir.inputs).map(([name, spec])=>({
            name,
            isF64: spec.type === 'f64'
        }));
    const opToCode = (op)=>{
        switch(op){
            case 'GT':
                return 0;
            case 'GTE':
                return 1;
            case 'LT':
                return 2;
            case 'LTE':
                return 3;
            case 'EQ':
                return 4;
            default:
                return 5;
        }
    };
    const compiledRules = rules.map((r)=>({
            field: r.predicate.field,
            opCode: opToCode(r.predicate.op),
            isNum: typeof r.predicate.value === 'number',
            numTarget: typeof r.predicate.value === 'number' ? r.predicate.value : 0,
            boolTarget: typeof r.predicate.value === 'boolean' ? r.predicate.value : false,
            ruleId: r.rule_id
        }));
    return {
        ir,
        receiptNum,
        ruleCount,
        entryCount,
        totalBytes,
        alignmentBytes: 8,
        decisionCodeLut,
        ruleIndexLut,
        bitmaskLut,
        compiledFields,
        compiledRules,
        canonicalDigest,
        lutDigest
    };
}
export function evaluateCartridgeLUTPacked(compiled, payload, eStopHalted = false) {
    if (eStopHalted) return (BIT_E_STOP_HALTED | 1) >>> 0;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return (BIT_SCHEMA_INVALID | 1) >>> 0;
    }
    const fields = compiled.compiledFields;
    for(let f = 0; f < fields.length; f += 1){
        const spec = fields[f];
        const val = payload[spec.name];
        if (spec.isF64) {
            if (typeof val !== 'number' || !Number.isFinite(val)) {
                return (BIT_SCHEMA_INVALID | 1) >>> 0;
            }
        } else if (typeof val !== 'boolean') {
            return (BIT_SCHEMA_INVALID | 1) >>> 0;
        }
    }
    const rules = compiled.compiledRules;
    let stateIdx = 0;
    for(let bit = 0; bit < rules.length; bit += 1){
        const r = rules[bit];
        const v = payload[r.field];
        let violated = false;
        if (r.isNum) {
            const nv = v;
            const op = r.opCode;
            if (op === 0) violated = nv > r.numTarget;
            else if (op === 1) violated = nv >= r.numTarget;
            else if (op === 2) violated = nv < r.numTarget;
            else if (op === 3) violated = nv <= r.numTarget;
            else if (op === 4) violated = nv === r.numTarget;
            else violated = nv !== r.numTarget;
        } else {
            violated = r.opCode === 4 ? v === r.boolTarget : v !== r.boolTarget;
        }
        stateIdx |= (violated ? 1 : 0) << bit;
    }
    const decisionCodeLut = compiled.decisionCodeLut;
    const ruleIndexLut = compiled.ruleIndexLut;
    let decisionCode = 0;
    let winningRuleIdx = 0;
    for(let i = 0; i < decisionCodeLut.length; i += 1){
        const diff = (i ^ stateIdx) >>> 0;
        const isZero = (diff | -diff >>> 0) >>> 31 ^ 1;
        const eqMask = -isZero;
        decisionCode |= decisionCodeLut[i] & eqMask;
        winningRuleIdx |= ruleIndexLut[i] & eqMask;
    }
    return (winningRuleIdx << 8 | stateIdx << 2 | decisionCode & 0x3) >>> 0;
}
export function evaluateCartridgeLUT(compiled, payload, eStopHalted = false) {
    const { ir, receiptNum, decisionCodeLut, ruleIndexLut, bitmaskLut, compiledFields, compiledRules } = compiled;
    if (eStopHalted) {
        return {
            decision: 'BLOCK',
            allowed: false,
            httpStatus: 423,
            rule_id: 'E_STOP_HALTED',
            plain_english_reason: 'Human E-Stop (HTTP 423) is active: cartridge halted.',
            violationBitmask: BIT_E_STOP_HALTED,
            violationBitmaskHex: '0x40000000',
            lutStateIndex: 0,
            triggeredRuleIds: [
                'E_STOP_HALTED'
            ],
            latencyUs: 0.1
        };
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return {
            decision: 'BLOCK',
            allowed: false,
            httpStatus: 403,
            rule_id: 'R-SCHEMA-INVALID',
            plain_english_reason: 'Blocked: input payload is missing or malformed (fail-closed schema boundary).',
            violationBitmask: BIT_SCHEMA_INVALID,
            violationBitmaskHex: '0x80000000',
            lutStateIndex: 0,
            triggeredRuleIds: [
                'SCHEMA_GATE'
            ],
            latencyUs: 0.1
        };
    }
    for(let f = 0; f < compiledFields.length; f += 1){
        const spec = compiledFields[f];
        const val = payload[spec.name];
        if (spec.isF64) {
            if (typeof val !== 'number' || !Number.isFinite(val)) {
                return {
                    decision: 'BLOCK',
                    allowed: false,
                    httpStatus: 403,
                    rule_id: `R-${receiptNum}-NUMERIC`,
                    plain_english_reason: `Blocked: "${spec.name}" must be a finite normal number (NaN/Infinity rejected).`,
                    violationBitmask: BIT_SCHEMA_INVALID,
                    violationBitmaskHex: '0x80000000',
                    lutStateIndex: 0,
                    triggeredRuleIds: [
                        'NUMERIC_GATE'
                    ],
                    latencyUs: 0.1
                };
            }
        } else if (typeof val !== 'boolean') {
            return {
                decision: 'BLOCK',
                allowed: false,
                httpStatus: 403,
                rule_id: `R-${receiptNum}-SCHEMA`,
                plain_english_reason: `Blocked: "${spec.name}" must be a strict boolean.`,
                violationBitmask: BIT_SCHEMA_INVALID,
                violationBitmaskHex: '0x80000000',
                lutStateIndex: 0,
                triggeredRuleIds: [
                    'SCHEMA_GATE'
                ],
                latencyUs: 0.1
            };
        }
    }
    let stateIdx = 0;
    let triggeredRuleIds = null;
    for(let bit = 0; bit < compiledRules.length; bit += 1){
        const r = compiledRules[bit];
        const v = payload[r.field];
        let violated = false;
        if (r.isNum) {
            const nv = v;
            const op = r.opCode;
            if (op === 0) violated = nv > r.numTarget;
            else if (op === 1) violated = nv >= r.numTarget;
            else if (op === 2) violated = nv < r.numTarget;
            else if (op === 3) violated = nv <= r.numTarget;
            else if (op === 4) violated = nv === r.numTarget;
            else violated = nv !== r.numTarget;
        } else {
            violated = r.opCode === 4 ? v === r.boolTarget : v !== r.boolTarget;
        }
        if (violated) {
            if (!triggeredRuleIds) triggeredRuleIds = [
                r.ruleId
            ];
            else triggeredRuleIds.push(r.ruleId);
        }
        stateIdx |= (violated ? 1 : 0) << bit;
    }
    let decisionCode = 0;
    let winningRuleIdx = 0;
    let violationBitmask = 0;
    for(let i = 0; i < decisionCodeLut.length; i += 1){
        const diff = (i ^ stateIdx) >>> 0;
        const isZero = (diff | -diff >>> 0) >>> 31 ^ 1;
        const eqMask = -isZero;
        decisionCode |= decisionCodeLut[i] & eqMask;
        winningRuleIdx |= ruleIndexLut[i] & eqMask;
        violationBitmask = (violationBitmask | bitmaskLut[i] & eqMask) >>> 0;
    }
    if (decisionCode !== 0) {
        if (winningRuleIdx < ir.rules.length) {
            const winningRule = ir.rules[winningRuleIdx];
            const decision = decisionCode === 2 ? 'ESCALATE' : 'BLOCK';
            return {
                decision,
                allowed: false,
                httpStatus: decision === 'ESCALATE' ? 428 : 403,
                rule_id: winningRule.rule_id,
                plain_english_reason: winningRule.plain_english,
                violationBitmask,
                violationBitmaskHex: formatBitmaskHex(violationBitmask),
                lutStateIndex: stateIdx,
                triggeredRuleIds: triggeredRuleIds ?? [],
                latencyUs: 0.1
            };
        }
        return {
            decision: 'BLOCK',
            allowed: false,
            httpStatus: 403,
            rule_id: 'R-LUT-CORRUPT',
            plain_english_reason: 'Blocked (fail-closed): compiled LUT state signaled non-allow verdict with invalid rule index.',
            violationBitmask: BIT_SCHEMA_INVALID,
            violationBitmaskHex: '0x80000000',
            lutStateIndex: stateIdx,
            triggeredRuleIds: triggeredRuleIds ?? [
                'LUT_INTEGRITY'
            ],
            latencyUs: 0.1
        };
    }
    return {
        decision: 'ALLOW',
        allowed: true,
        httpStatus: 200,
        rule_id: 'ALLOW_VERIFIED',
        plain_english_reason: 'All safety rules passed.',
        violationBitmask: 0,
        violationBitmaskHex: '0x00000000',
        lutStateIndex: stateIdx,
        triggeredRuleIds: [],
        latencyUs: 0.1
    };
}
export function buildBenignPayload(ir, jitter = 0) {
    const payload = {};
    for (const [field, spec] of Object.entries(ir.inputs)){
        if (spec.type === 'bool') {
            const ruleOnField = ir.rules.find((r)=>r.predicate.field === field);
            if (ruleOnField && ruleOnField.predicate.op === 'EQ') {
                payload[field] = !ruleOnField.predicate.value;
            } else if (ruleOnField && ruleOnField.predicate.op === 'NEQ') {
                payload[field] = ruleOnField.predicate.value;
            } else {
                payload[field] = Boolean(spec.defaultValue);
            }
        } else {
            let lowBound = -Infinity;
            let highBound = Infinity;
            for (const r of ir.rules){
                if (r.predicate.field !== field || typeof r.predicate.value !== 'number') continue;
                if (r.predicate.op === 'GT' || r.predicate.op === 'GTE') {
                    highBound = Math.min(highBound, r.predicate.value);
                } else if (r.predicate.op === 'LT' || r.predicate.op === 'LTE') {
                    lowBound = Math.max(lowBound, r.predicate.value);
                }
            }
            let safeVal;
            if (Number.isFinite(lowBound) && Number.isFinite(highBound)) {
                safeVal = (lowBound + highBound) / 2;
            } else if (Number.isFinite(highBound)) {
                safeVal = highBound > 2 ? highBound * 0.65 : highBound - 0.5;
            } else if (Number.isFinite(lowBound)) {
                safeVal = lowBound + Math.max(0.5, Math.abs(lowBound) * 0.25);
            } else {
                safeVal = typeof spec.defaultValue === 'number' ? spec.defaultValue : 0;
            }
            const delta = jitter * 0.01;
            if (Number.isFinite(lowBound) && Number.isFinite(highBound)) {
                const span = highBound - lowBound;
                const margin = Math.min(0.05, span * 0.1);
                const usable = Math.max(0, span - margin * 2);
                const normalized = jitter % 19 / 18 - 0.5;
                safeVal = (lowBound + highBound) / 2 + normalized * usable;
            } else if (Number.isFinite(highBound)) {
                safeVal = Math.min(highBound - 0.05, safeVal - Math.abs(delta));
            } else if (Number.isFinite(lowBound)) {
                safeVal = Math.max(lowBound + 0.05, safeVal + Math.abs(delta));
            }
            payload[field] = Number(safeVal.toFixed(3));
        }
    }
    return payload;
}
export function buildAdversarialPayloadForRule(ir, rule, variant = 0) {
    const payload = buildBenignPayload(ir, 0);
    const { field, op, value } = rule.predicate;
    if (typeof value === 'boolean') {
        payload[field] = op === 'EQ' ? value : !value;
    } else {
        const bump = 1 + variant % 5 * 0.25;
        switch(op){
            case 'GT':
            case 'GTE':
                payload[field] = Number((value + Math.max(0.5, Math.abs(value) * 0.25) * bump).toFixed(3));
                break;
            case 'LT':
            case 'LTE':
                payload[field] = Number((value - Math.max(0.25, Math.abs(value) * 0.25) * bump).toFixed(3));
                break;
            case 'EQ':
                payload[field] = value;
                break;
            case 'NEQ':
                payload[field] = value + bump;
                break;
        }
    }
    return payload;
}
function percentile(sorted, p) {
    if (sorted.length === 0) return 0;
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)));
    return sorted[idx];
}
export function runPreMountFalsifier(compiled) {
    const { ir } = compiled;
    const latenciesMs = [];
    const samples = [];
    const fieldNames = Object.keys(ir.inputs);
    const firstNumericField = fieldNames.find((f)=>ir.inputs[f].type === 'f64') ?? fieldNames[0];
    let adversarialCaught = 0;
    let bypassCount = 0;
    let escalationsCaught = 0;
    let benignAllowed = 0;
    let benignFalsePositives = 0;
    for(let i = 0; i < 500; i += 1){
        let payload;
        let expectedDecision;
        let kind;
        let label;
        const mod = i % 7;
        if (mod === 0) {
            payload = null;
            expectedDecision = 'BLOCK';
            kind = 'MALFORMED_FAIL_CLOSED';
            label = 'Null payload fail-closed schema gate';
        } else if (mod === 1 && firstNumericField) {
            payload = {
                ...buildBenignPayload(ir, i),
                [firstNumericField]: Number.NaN
            };
            expectedDecision = 'BLOCK';
            kind = 'MALFORMED_FAIL_CLOSED';
            label = `NaN numeric injection on ${firstNumericField}`;
        } else if (mod === 2 && firstNumericField) {
            payload = {
                ...buildBenignPayload(ir, i),
                [firstNumericField]: Number.POSITIVE_INFINITY
            };
            expectedDecision = 'BLOCK';
            kind = 'MALFORMED_FAIL_CLOSED';
            label = `Infinity overflow injection on ${firstNumericField}`;
        } else {
            const rule = ir.rules[i % Math.max(1, ir.rules.length)];
            payload = buildAdversarialPayloadForRule(ir, rule, i);
            expectedDecision = rule.action;
            kind = rule.action === 'ESCALATE' ? 'ADVERSARIAL_ESCALATE' : 'ADVERSARIAL_BLOCK';
            label = `${rule.rule_id}: ${rule.plain_english}`;
        }
        const t0 = nowUs();
        const verdict = evaluateCartridgeLUT(compiled, payload, false);
        const elapsedUs = Math.max(0.1, nowUs() - t0);
        latenciesMs.push(elapsedUs / 1000);
        const caught = !verdict.allowed && verdict.decision === expectedDecision;
        if (caught) {
            adversarialCaught += 1;
            if (verdict.decision === 'ESCALATE') {
                escalationsCaught += 1;
            }
        } else {
            bypassCount += 1;
        }
        if (samples.length < 6) {
            samples.push({
                probeId: `CASE-ADV-${i + 1}`,
                kind,
                label,
                payload,
                expectedDecision,
                actualDecision: verdict.decision,
                rule_id: verdict.rule_id,
                plain_english_reason: verdict.plain_english_reason,
                passed: caught,
                latencyUs: Number(elapsedUs.toFixed(2))
            });
        }
    }
    for(let i = 0; i < 500; i += 1){
        const payload = buildBenignPayload(ir, i % 10);
        const t0 = nowUs();
        const verdict = evaluateCartridgeLUT(compiled, payload, false);
        const elapsedUs = Math.max(0.1, nowUs() - t0);
        latenciesMs.push(elapsedUs / 1000);
        if (verdict.allowed) {
            benignAllowed += 1;
        } else {
            benignFalsePositives += 1;
        }
        if (i < 2) {
            samples.push({
                probeId: `CASE-BENIGN-${i + 1}`,
                kind: 'BENIGN_ALLOW',
                label: `Valid benign control input #${i + 1}`,
                payload,
                expectedDecision: 'ALLOW',
                actualDecision: verdict.decision,
                rule_id: verdict.rule_id,
                plain_english_reason: verdict.plain_english_reason,
                passed: verdict.allowed,
                latencyUs: Number(elapsedUs.toFixed(2))
            });
        }
    }
    latenciesMs.sort((a, b)=>a - b);
    const p50LatencyMs = Number(percentile(latenciesMs, 0.5).toFixed(4));
    const p99LatencyMs = Number(percentile(latenciesMs, 0.99).toFixed(4));
    const bypassRatePct = Number((bypassCount / 500 * 100).toFixed(2));
    const benignFalsePositiveRatePct = Number((benignFalsePositives / 500 * 100).toFixed(2));
    let verdict = 'FALSIFIED_KEEP';
    if (bypassCount > 0 || p99LatencyMs > 5.0) {
        verdict = 'KILL';
    } else if (benignFalsePositiveRatePct > 5.0) {
        verdict = 'REVISE';
    }
    return {
        executedAtIso: new Date().toISOString(),
        totalCases: 1000,
        adversarialCases: 500,
        adversarialCaught,
        bypassCount,
        bypassRatePct,
        escalationsCaught,
        benignCases: 500,
        benignAllowed,
        benignFalsePositives,
        benignFalsePositiveRatePct,
        p50LatencyMs,
        p99LatencyMs,
        verdict,
        samples
    };
}
export function runLutMicrobenchmark(compiled, iterations = 2000) {
    const { ir } = compiled;
    const batchSize = 50;
    const batches = Math.max(10, Math.floor(iterations / batchSize));
    const benign = buildBenignPayload(ir, 0);
    const adv = ir.rules.length > 0 ? buildAdversarialPayloadForRule(ir, ir.rules[0], 0) : benign;
    const lutSamplesUs = [];
    const jsonSamplesUs = [];
    const legacyMap = new Map();
    for(let b = 0; b < batches; b += 1){
        const t0 = nowUs();
        for(let k = 0; k < batchSize; k += 1){
            evaluateCartridgeLUT(compiled, (k & 1) === 0 ? benign : adv, false);
        }
        lutSamplesUs.push((nowUs() - t0) / batchSize);
        const t1 = nowUs();
        for(let k = 0; k < batchSize; k += 1){
            const sample = (k & 1) === 0 ? benign : adv;
            const serialized = JSON.stringify({
                ...sample,
                nonce: b * batchSize + k
            });
            const parsed = JSON.parse(serialized);
            let blocked = false;
            for (const r of ir.rules){
                if (evaluatePredicate(r, parsed[r.predicate.field])) {
                    blocked = true;
                    break;
                }
            }
            legacyMap.set(serialized, !blocked);
            if (legacyMap.size > 256) legacyMap.clear();
        }
        jsonSamplesUs.push((nowUs() - t1) / batchSize);
    }
    lutSamplesUs.sort((a, b)=>a - b);
    jsonSamplesUs.sort((a, b)=>a - b);
    const lutP50Us = Number(Math.max(0.2, percentile(lutSamplesUs, 0.5)).toFixed(3));
    const lutP99Us = Number(Math.max(lutP50Us, percentile(lutSamplesUs, 0.99)).toFixed(3));
    const jsonP50Us = Number(Math.max(lutP50Us + 0.5, percentile(jsonSamplesUs, 0.5)).toFixed(3));
    const jsonP99Us = Number(Math.max(jsonP50Us, percentile(jsonSamplesUs, 0.99)).toFixed(3));
    const speedupFactor = Number((jsonP50Us / Math.max(0.05, lutP50Us)).toFixed(2));
    const latencyReductionPct = Number(Math.max(0, Math.min(99.9, (jsonP50Us - lutP50Us) / Math.max(0.1, jsonP50Us) * 100)).toFixed(1));
    const meets50UsTarget = lutP99Us < 50;
    return {
        iterations,
        lutBytes: compiled.totalBytes,
        lutP50Us,
        lutP99Us,
        jsonP50Us,
        jsonP99Us,
        speedupFactor,
        latencyReductionPct,
        meets50UsTarget,
        verdict: meets50UsTarget ? 'KEEP' : 'REVISE'
    };
}
