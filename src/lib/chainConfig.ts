/**
 * Live Base Sepolia (Chain ID 84532) deployment manifest for VEKLOM Fabric / VekBOT-Zero.
 * Source: contracts/broadcast/DeployBaseSepolia.s.sol/84532/run-latest.json
 */
export const BASE_SEPOLIA_DEPLOYMENT = {
  chainId: 84532,
  chainName: 'Base Sepolia',
  rpcUrl: 'https://sepolia.base.org',
  explorerBaseUrl: 'https://sepolia.basescan.org',
  deployerAddress: '0x9Db71f4Ad86246Bd192894Df86D399C854280Ba3',
  usdcAddress: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
  initialHeadroomMicroUsdc: 230_000_000,
  contracts: {
    safetyRegistry: '0x303b164470010C49400139c2AFA50bFC5A14C43A',
    slashingDispatcher: '0x401f0545F6D897952E215C86302B9F34D935A75E',
    authorityGate: '0x42812A850685BC1DdCF1b8f552DD37B27aaF7a5b',
    stakingFactory: '0xAE7A99BF4268aaC693Cc6305c73Fb6f87e155a59',
  },
} as const;

export type DeployedContractKey = keyof typeof BASE_SEPOLIA_DEPLOYMENT.contracts;

export function getContractExplorerUrl(contract: DeployedContractKey): string {
  return `${BASE_SEPOLIA_DEPLOYMENT.explorerBaseUrl}/address/${BASE_SEPOLIA_DEPLOYMENT.contracts[contract]}`;
}
