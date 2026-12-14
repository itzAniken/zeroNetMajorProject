// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title AuditRegistry
 * @dev Stores an on-chain anchor for each verified emission report.
 *      An anchor holds the SHA-256 hash of the audit report, the verified
 *      emission value (kg CO2e) and the auditor that signed it off.
 *      Anchors are keyed by company and reporting period (YYYYMM), and a
 *      period can only be anchored once (append-only; corrections are made
 *      by anchoring a superseding record under a new key off-chain).
 */
contract AuditRegistry is Ownable {
    struct Anchor {
        bytes32 reportHash;   // SHA-256 of the audit report
        uint64 emissionKg;    // verified emissions, kg CO2e
        address auditor;      // auditor who anchored the record
        uint64 anchoredAt;    // block timestamp
    }

    // companyId (keccak256 of the off-chain company id) => period (YYYYMM) => anchor
    mapping(bytes32 => mapping(uint32 => Anchor)) public auditAnchors;
    mapping(address => bool) public isAuditor;

    event AuditorSet(address indexed auditor, bool allowed);
    event AuditAnchored(
        bytes32 indexed companyId,
        uint32 indexed period,
        bytes32 reportHash,
        uint64 emissionKg,
        address indexed auditor
    );

    constructor() Ownable(msg.sender) {
        isAuditor[msg.sender] = true;
        emit AuditorSet(msg.sender, true);
    }

    function setAuditor(address auditor, bool allowed) external onlyOwner {
        require(auditor != address(0), "Invalid auditor");
        isAuditor[auditor] = allowed;
        emit AuditorSet(auditor, allowed);
    }

    /**
     * @dev Anchor a verified audit. Reverts if the period is already anchored.
     * @param companyId keccak256 hash of the company's registry id.
     * @param period Reporting month as YYYYMM (e.g. 202611).
     * @param reportHash SHA-256 hash of the audit report file.
     * @param emissionKg Verified emissions in kg CO2e.
     */
    function anchorAudit(
        bytes32 companyId,
        uint32 period,
        bytes32 reportHash,
        uint64 emissionKg
    ) external {
        require(isAuditor[msg.sender], "Not an auditor");
        require(reportHash != bytes32(0), "Empty hash");
        uint32 month = period % 100;
        require(period >= 200001 && month >= 1 && month <= 12, "Invalid period");
        require(auditAnchors[companyId][period].reportHash == bytes32(0), "Period already anchored");

        auditAnchors[companyId][period] = Anchor({
            reportHash: reportHash,
            emissionKg: emissionKg,
            auditor: msg.sender,
            anchoredAt: uint64(block.timestamp)
        });

        emit AuditAnchored(companyId, period, reportHash, emissionKg, msg.sender);
    }

    /**
     * @dev Check that a report hash matches the anchored record.
     */
    function verifyReport(bytes32 companyId, uint32 period, bytes32 reportHash) external view returns (bool) {
        bytes32 stored = auditAnchors[companyId][period].reportHash;
        return stored != bytes32(0) && stored == reportHash;
    }
}
