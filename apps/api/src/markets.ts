// Avantis pair catalog with Pyth feed IDs across every category Pyth supports.
// Live prices fetched from Pyth Hermes (cache 30s).

export type PairCategory = "crypto" | "forex" | "commodities" | "indices" | "stocks";

export interface PairDef {
  index: number;
  symbol: string;
  display: string;
  base: string;
  category: PairCategory;
  pythId?: string;
}

// Curated catalogue derived from Avantis PairStorage + Pyth Hermes feed catalogue.
export const PAIRS: PairDef[] = [
  { index: 0, symbol: "ETH-USD", display: "ETH/USD", base: "ETH", category: "crypto", pythId: "ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace" },
  { index: 1, symbol: "BTC-USD", display: "BTC/USD", base: "BTC", category: "crypto", pythId: "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43" },
  { index: 2, symbol: "SOL-USD", display: "SOL/USD", base: "SOL", category: "crypto", pythId: "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d" },
  { index: 3, symbol: "BNB-USD", display: "BNB/USD", base: "BNB", category: "crypto", pythId: "2f95862b045670cd22bee3114c39763a4a08beeb663b145d283c31d7d1101c4f" },
  { index: 4, symbol: "ARB-USD", display: "ARB/USD", base: "ARB", category: "crypto", pythId: "3fa4252848f9f0a1480be62745a4629d9eb1322aebab8a791e344b3b9c1adcf5" },
  { index: 5, symbol: "DOGE-USD", display: "DOGE/USD", base: "DOGE", category: "crypto", pythId: "dcef50dd0a4cd2dcc17e45df1676dcb336a11a61c69df7a0299b0150c672d25c" },
  { index: 6, symbol: "AVAX-USD", display: "AVAX/USD", base: "AVAX", category: "crypto", pythId: "93da3352f9f1d105fdfe4971cfa80e9dd777bfc5d0f683ebb6e1294b92137bb7" },
  { index: 7, symbol: "OP-USD", display: "OP/USD", base: "OP", category: "crypto", pythId: "385f64d993f7b77d8182ed5003d97c60aa3361f3cecfe711544d2d59165e9bdf" },
  { index: 8, symbol: "POL-USD", display: "POL/USD", base: "POL", category: "crypto", pythId: "ffd11c5a1cfd42f80afb2df4d9f264c15f956d68153335374ec10722edd70472" },
  { index: 9, symbol: "TIA-USD", display: "TIA/USD", base: "TIA", category: "crypto", pythId: "09f7c1d7dfbb7df2b8fe3d3d87ee94a2259d212da4f30c1f0540d066dfa44723" },
  { index: 10, symbol: "SEI-USD", display: "SEI/USD", base: "SEI", category: "crypto", pythId: "53614f1cb0c031d4af66c04cb9c756234adad0e1cee85303795091499a4084eb" },
  { index: 11, symbol: "EUR-USD", display: "EUR/USD", base: "EUR", category: "forex", pythId: "a995d00bb36a63cef7fd2c287dc105fc8f3d93779f062f09551b0af3e81ec30b" },
  { index: 12, symbol: "USD-JPY", display: "USD/JPY", base: "USD", category: "forex", pythId: "ef2c98c804ba503c6a707e38be4dfbb16683775f195b091252bf24693042fd52" },
  { index: 13, symbol: "GBP-USD", display: "GBP/USD", base: "GBP", category: "forex", pythId: "84c2dde9633d93d1bcad84e7dc41c9d56578b7ec52fabedc1f335d673df0a7c1" },
  { index: 14, symbol: "USD-CAD", display: "USD/CAD", base: "USD", category: "forex", pythId: "3112b03a41c910ed446852aacf67118cb1bec67b2cd0b9a214c58cc0eaa2ecca" },
  { index: 15, symbol: "USD-CHF", display: "USD/CHF", base: "USD", category: "forex", pythId: "0b1e3297e69f162877b577b0d6a47a0d63b2392bc8499e6540da4187a63e28f8" },
  { index: 16, symbol: "USD-SEK", display: "USD/SEK", base: "USD", category: "forex", pythId: "8ccb376aa871517e807358d4e3cf0bc7fe4950474dbe6c9ffc21ef64e43fc676" },
  { index: 17, symbol: "AUD-USD", display: "AUD/USD", base: "AUD", category: "forex", pythId: "67a6f93030420c1c9e3fe37c1ab6b77966af82f995944a9fefce357a22854a80" },
  { index: 18, symbol: "NZD-USD", display: "NZD/USD", base: "NZD", category: "forex", pythId: "92eea8ba1b00078cdc2ef6f64f091f262e8c7d0576ee4677572f314ebfafa4c7" },
  { index: 19, symbol: "USD-SGD", display: "USD/SGD", base: "USD", category: "forex", pythId: "396a969a9c1480fa15ed50bc59149e2c0075a72fe8f458ed941ddec48bdb4918" },
  { index: 20, symbol: "XAG-USD", display: "XAG/USD", base: "XAG", category: "commodities", pythId: "f2fb02c32b055c805e7238d628e5e9dadef274376114eb1f012337cabe93871e" },
  { index: 21, symbol: "XAU-USD", display: "XAU/USD", base: "XAU", category: "commodities", pythId: "765d2ba906dbc32ca17cc11f5310a89e9ee1f6420508c63861f2f8ba4ee34bb2" },
  { index: 22, symbol: "SHIB-USD", display: "SHIB/USD", base: "SHIB", category: "crypto", pythId: "f0d57deca57b3da2fe63a493f4c25925fdfd8edf834b20f93e1f84dbd1504d4a" },
  { index: 23, symbol: "PEPE-USD", display: "PEPE/USD", base: "PEPE", category: "crypto", pythId: "d69731a2e74ac1ce884fc3890f7ee324b6deb66147055249568869ed700882e4" },
  { index: 24, symbol: "BONK-USD", display: "BONK/USD", base: "BONK", category: "crypto", pythId: "72b021217ca3fe68922a19aaf990109cb9d84e9ad004b4d2025ad6f529314419" },
  { index: 25, symbol: "WIF-USD", display: "WIF/USD", base: "WIF", category: "crypto", pythId: "4ca4beeca86f0d164160323817a4e42b10010a724c2217c6ee41b54cd4cc61fc" },
  { index: 26, symbol: "RENDER-USD", display: "RENDER/USD", base: "RENDER", category: "crypto", pythId: "3d4a2bd9535be6ce8059d75eadeba507b043257321aa544717c56fa19b49e35d" },
  { index: 27, symbol: "WLD-USD", display: "WLD/USD", base: "WLD", category: "crypto", pythId: "d6835ad1f773de4a378115eb6824bd0c0e42d84d1c84d9750e853fb6b6c7794a" },
  // FET rebranded to ASI Alliance — Pyth retired the old feed id (b98e7ae…) and
  // publishes the merged ticker at 7da003a…
  { index: 28, symbol: "FET-USD", display: "FET/USD", base: "FET", category: "crypto", pythId: "7da003ada32eabbac855af3d22fcf0fe692cc589f0cfd5ced63cf0bdcc742efe" },
  { index: 29, symbol: "ARKM-USD", display: "ARKM/USD", base: "ARKM", category: "crypto", pythId: "7677dd124dee46cfcd46ff03cf405fb0ed94b1f49efbea3444aadbda939a7ad3" },
  { index: 30, symbol: "PENDLE-USD", display: "PENDLE/USD", base: "PENDLE", category: "crypto", pythId: "9a4df90b25497f66b1afb012467e316e801ca3d839456db028892fe8c70c8016" },
  { index: 31, symbol: "ONDO-USD", display: "ONDO/USD", base: "ONDO", category: "crypto", pythId: "d40472610abe56d36d065a0cf889fc8f1dd9f3b7f2a478231a5fc6df07ea5ce3" },
  { index: 33, symbol: "DYM-USD", display: "DYM/USD", base: "DYM", category: "crypto", pythId: "a9f3b2a89c6f85a6c20a9518abde39b944e839ca49a0c92307c65974d3f14a57" },
  { index: 34, symbol: "ORDI-USD", display: "ORDI/USD", base: "ORDI", category: "crypto", pythId: "193c739db502aadcef37c2589738b1e37bdb257d58cf1ab3c7ebc8e6df4e3ec0" },
  { index: 35, symbol: "STX-USD", display: "STX/USD", base: "STX", category: "crypto", pythId: "ec7a775f46379b5e943c3526b1c8d54cd49749176b0b98e02dde68d1bd335c17" },
  { index: 36, symbol: "ENA-USD", display: "ENA/USD", base: "ENA", category: "crypto", pythId: "b7910ba7322db020416fcac28b48c01212fd9cc8fbcbaf7d30477ed8605f6bd4" },
  { index: 37, symbol: "AERO-USD", display: "AERO/USD", base: "AERO", category: "crypto", pythId: "9db37f4d5654aad3e37e2e14ffd8d53265fb3026d1d8f91146539eebaa2ef45f" },
  { index: 38, symbol: "ETHFI-USD", display: "ETHFI/USD", base: "ETHFI", category: "crypto", pythId: "b27578a9654246cb0a2950842b92330e9ace141c52b63829cc72d5c45a5a595a" },
  { index: 39, symbol: "JUP-USD", display: "JUP/USD", base: "JUP", category: "crypto", pythId: "0a0408d619e9380abad35060f9192039ed5042fa6f82301d0e48bb52be830996" },
  { index: 40, symbol: "REZ-USD", display: "REZ/USD", base: "REZ", category: "crypto", pythId: "9df307038f76e26ba0f9aaa1d5eefce919bf5b7b282d0ad247d4f77ffb506ede" },
  { index: 41, symbol: "LINK-USD", display: "LINK/USD", base: "LINK", category: "crypto", pythId: "8ac0c70fff57e9aefdf5edf44b51d62c2d433653cbb2cf5cc06bb115af04d221" },
  { index: 42, symbol: "LDO-USD", display: "LDO/USD", base: "LDO", category: "crypto", pythId: "c63e2a7f37a04e5e614c07238bedb25dcc38927fba8fe890597a593c0b2fa4ad" },
  { index: 43, symbol: "NEAR-USD", display: "NEAR/USD", base: "NEAR", category: "crypto", pythId: "c415de8d2eba7db216527dff4b60e8f3a5311c740dadb233e13e12547e226750" },
  { index: 44, symbol: "INJ-USD", display: "INJ/USD", base: "INJ", category: "crypto", pythId: "7a5bc1d2b56ad029048cd63964b3ad2776eadf812edc1a43a31406cb54bff592" },
  { index: 45, symbol: "ZK-USD", display: "ZK/USD", base: "ZK", category: "crypto", pythId: "cc03dc09298fb447e0bf9afdb760d5b24340fd2167fd33d8967dd8f9a141a2e8" },
  { index: 46, symbol: "ZRO-USD", display: "ZRO/USD", base: "ZRO", category: "crypto", pythId: "3bd860bea28bf982fa06bcf358118064bb114086cc03993bd76197eaab0b8018" },
  { index: 48, symbol: "AAVE-USD", display: "AAVE/USD", base: "AAVE", category: "crypto", pythId: "2b9ab1e972a281585084148ba1389800799bd4be63b957507db1349314e47445" },
  { index: 49, symbol: "SUI-USD", display: "SUI/USD", base: "SUI", category: "crypto", pythId: "23d7315113f5b1d3ba7a83604c44b94d79f4fd69af77f804fc7f920a6dc65744" },
  { index: 50, symbol: "TAO-USD", display: "TAO/USD", base: "TAO", category: "crypto", pythId: "410f41de235f2db824e562ea7ab2d3d3d4ff048316c61d629c0b93f58584e1af" },
  { index: 51, symbol: "EIGEN-USD", display: "EIGEN/USD", base: "EIGEN", category: "crypto", pythId: "c65db025687356496e8653d0d6608eec64ce2d96e2e28c530e574f0e4f712380" },
  { index: 52, symbol: "USD-TRY", display: "USD/TRY", base: "USD", category: "forex", pythId: "032a2eba1c2635bf973e95fb62b2c0705c1be2603b9572cc8d5edeaf8744e058" },
  { index: 53, symbol: "BRETT-USD", display: "BRETT/USD", base: "BRETT", category: "crypto", pythId: "9b5729efe3d68e537cdcb2ca70444dea5f06e1660b562632609757076d0b9448" },
  { index: 54, symbol: "POPCAT-USD", display: "POPCAT/USD", base: "POPCAT", category: "crypto", pythId: "b9312a7ee50e189ef045aa3c7842e099b061bd9bdc99ac645956c3b660dc8cce" },
  { index: 55, symbol: "GOAT-USD", display: "GOAT/USD", base: "GOAT", category: "crypto", pythId: "f7731dc812590214d3eb4343bfb13d1b4cfa9b1d4e020644b5d5d8e07d60c66c" },
  { index: 56, symbol: "APE-USD", display: "APE/USD", base: "APE", category: "crypto", pythId: "15add95022ae13563a11992e727c91bdb6b55bc183d9d747436c80a483d8c864" },
  { index: 57, symbol: "APT-USD", display: "APT/USD", base: "APT", category: "crypto", pythId: "03ae4db29ed4ae33d323568895aa00337e658e348b37509f5372ae51f0af00d5" },
  { index: 58, symbol: "CHILLGUY-USD", display: "CHILLGUY/USD", base: "CHILLGUY", category: "crypto", pythId: "d98869edbb4a0d2803dc1054405bceb1ddc546bfc9a3d0e31bb0e0448e6181e1" },
  { index: 59, symbol: "XRP-USD", display: "XRP/USD", base: "XRP", category: "crypto", pythId: "ec5d399846a9209f3fe5881d70aae9268c94339ff9817e8d18ff19fa05eea1c8" },
  { index: 60, symbol: "TRUMP-USD", display: "TRUMP/USD", base: "TRUMP", category: "crypto", pythId: "879551021853eec7a7dc827578e8e69da7e4fa8148339aa0d3d5296405be4b1a" },
  { index: 61, symbol: "FARTCOIN-USD", display: "FARTCOIN/USD", base: "FARTCOIN", category: "crypto", pythId: "58cd29ef0e714c5affc44f269b2c1899a52da4169d7acc147b9da692e6953608" },
  { index: 62, symbol: "HYPE-USD", display: "HYPE/USD", base: "HYPE", category: "crypto", pythId: "4279e31cc369bbcc2faf022b382b080e32a8e689ff20fbc530d2a603eb6cd98b" },
  { index: 63, symbol: "BERA-USD", display: "BERA/USD", base: "BERA", category: "crypto", pythId: "962088abcfdbdb6e30db2e340c8cf887d9efb311b1f2f17b155a63dbb6d40265" },
  { index: 64, symbol: "KAITO-USD", display: "KAITO/USD", base: "KAITO", category: "crypto", pythId: "7302dee641a08507c297a7b0c8b3efa74a48a3baa6c040acab1e5209692b7e59" },
  { index: 65, symbol: "USOILSPOT-USD", display: "USOILSPOT/USD", base: "USOILSPOT", category: "commodities", pythId: "5519b89cd7b80d074113aae5d6555ddd74469222e331d9edc182c68153cf27b1" },
  { index: 66, symbol: "USD-CNH", display: "USD/CNH", base: "USD", category: "forex", pythId: "eef52e09c878ad41f6a81803e3640fe04dceea727de894edd4ea117e2e332e66" },
  { index: 67, symbol: "USD-INR", display: "USD/INR", base: "USD", category: "forex", pythId: "0ac0f9a2886fc2dd708bc66cc2cea359052ce89d324f45d95fadbc6c4fcf1809" },
  { index: 68, symbol: "USD-KRW", display: "USD/KRW", base: "USD", category: "forex", pythId: "e539120487c29b4defdf9a53d337316ea022a2688978a468f9efd847201be7e3" },
  { index: 69, symbol: "USD-MXN", display: "USD/MXN", base: "USD", category: "forex", pythId: "e13b1c1ffb32f34e1be9545583f01ef385fde7f42ee66049d30570dc866b77ca" },
  { index: 70, symbol: "USD-ZAR", display: "USD/ZAR", base: "USD", category: "forex", pythId: "389d889017db82bf42141f23b61b8de938a4e2d156e36312175bebf797f493f1" },
  { index: 71, symbol: "PENGU-USD", display: "PENGU/USD", base: "PENGU", category: "crypto", pythId: "bed3097008b9b5e3c93bec20be79cb43986b85a996475589351a21e67bae9b61" },
  { index: 72, symbol: "VIRTUAL-USD", display: "VIRTUAL/USD", base: "VIRTUAL", category: "crypto", pythId: "8132e3eb1dac3e56939a16ff83848d194345f6688bff97eb1c8bd462d558802b" },
  { index: 73, symbol: "USD-BRL", display: "USD/BRL", base: "USD", category: "forex", pythId: "d2db4dbf1aea74e0f666b0e8f73b9580d407f5e5cf931940b06dc633d7a95906" },
  { index: 74, symbol: "USD-IDR", display: "USD/IDR", base: "USD", category: "forex", pythId: "6693afcd49878bbd622e46bd805e7177932cf6ab0b1c91b135d71151b9207433" },
  { index: 75, symbol: "PUMP-USD", display: "PUMP/USD", base: "PUMP", category: "crypto", pythId: "7a01fca212788bba7c5bf8c9efd576a8a722f070d2c17596ff7bb609b8d5c3b9" },
  { index: 76, symbol: "ZORA-USD", display: "ZORA/USD", base: "ZORA", category: "crypto", pythId: "93eacee7286be62044cd8dfbdfdf1bea8f52a3ca6e0f512f4a05bd383f5666b1" },
  { index: 77, symbol: "USD-TWD", display: "USD/TWD", base: "USD", category: "forex", pythId: "489f02f2f13584026d63fd397c80ed3b414a2820c4d43da0306fc007fcd5a8e0" },
  { index: 78, symbol: "US500-USD", display: "US500/USD", base: "SP500", category: "indices", pythId: "19e09bb805456ada3979a7d1cbb4b6d63babc3a0f8e8a9509f68afa5c4c11cd5" },
  { index: 79, symbol: "US100-USD", display: "US100/USD", base: "NASDAQ", category: "indices", pythId: "9695e2b96ea7b3859da9ed25b7a46a920a776e2fdae19a7bcfdf2b219230452d" },
  { index: 80, symbol: "COIN-USD", display: "COIN/USD", base: "COIN", category: "stocks", pythId: "fee33f2a978bf32dd6b662b65ba8083c6773b494f8401194ec1870c640860245" },
  { index: 81, symbol: "NVDA-USD", display: "NVDA/USD", base: "NVDA", category: "stocks", pythId: "b1073854ed24cbc755dc527418f52b7d271f6cc967bbf8d8129112b18860a593" },
  { index: 82, symbol: "AAPL-USD", display: "AAPL/USD", base: "AAPL", category: "stocks", pythId: "49f6b65cb1de6b10eaf75e7c03ca029c306d0357e91b5311b175084a5ad55688" },
  { index: 83, symbol: "AMZN-USD", display: "AMZN/USD", base: "AMZN", category: "stocks", pythId: "b5d0e0fa58a1f8b81498ae670ce93c872d14434b72c364885d4fa1b257cbb07a" },
  { index: 84, symbol: "MSFT-USD", display: "MSFT/USD", base: "MSFT", category: "stocks", pythId: "d0ca23c1cc005e004ccf1db5bf76aeb6a49218f43dac3d4b275e92de12ded4d1" },
  { index: 85, symbol: "META-USD", display: "META/USD", base: "META", category: "stocks", pythId: "78a3e3b8e676a8f73c439f5d749737034b139bbbe899ba5775216fba596607fe" },
  { index: 86, symbol: "TSLA-USD", display: "TSLA/USD", base: "TSLA", category: "stocks", pythId: "16dad506d7db8da01c87581c87ca897a012a153557d4d578c3b9c9e1bc0632f1" },
  { index: 87, symbol: "GOOG-USD", display: "GOOG/USD", base: "GOOG", category: "stocks", pythId: "e65ff435be42630439c96396653a342829e877e2aafaeaf1a10d0ee5fd2cf3f2" },
  { index: 88, symbol: "AVNT-USD", display: "AVNT/USD", base: "AVNT", category: "crypto", pythId: "c4aa2587b3d35cd526b8e7827f78399d16c7861f719331869c07e5fa499606d0" },
  { index: 89, symbol: "ASTER-USD", display: "ASTER/USD", base: "ASTER", category: "crypto", pythId: "a903b5a82cb572397e3d47595d2889cf80513f5b4cf7a36b513ae10cc8b1e338" },
  { index: 90, symbol: "XPL-USD", display: "XPL/USD", base: "XPL", category: "crypto", pythId: "9873512f5cb33c77ad7a5af098d74812c62111166be395fd0941c8cedb9b00d4" },
  { index: 91, symbol: "HOOD-USD", display: "HOOD/USD", base: "HOOD", category: "stocks", pythId: "306736a4035846ba15a3496eed57225b64cc19230a50d14f3ed20fd7219b7849" },
  { index: 92, symbol: "ZEC-USD", display: "ZEC/USD", base: "ZEC", category: "crypto", pythId: "be9b59d178f0d6a97ab4c343bff2aa69caa1eaae3e9048a65788c529b125bb24" },
  { index: 93, symbol: "XMR-USD", display: "XMR/USD", base: "XMR", category: "crypto", pythId: "46b8cc9347f04391764a0361e0b17c3ba394b001e7c304f7650f6376e37c321d" },
  { index: 94, symbol: "MON-USD", display: "MON/USD", base: "MON", category: "crypto", pythId: "31491744e2dbf6df7fcf4ac0820d18a609b49076d45066d3568424e62f686cd1" },
  { index: 95, symbol: "LIT-USD", display: "LIT/USD", base: "LIT", category: "crypto", pythId: "c0c83f00c39165892d55dcd17ade2191e289697e2ac132d9ab721e20834e2a9e" },
  { index: 96, symbol: "WTI-USD", display: "WTI/USD", base: "WTI", category: "commodities", pythId: "ce4c15100156d27c8bdd044d9804294e7bc0944dbb5b2b82a61a7aa85b6b3a5e" },
  // BRENT spot retired by Pyth; only month-coded futures (BRENTM6/U6/V6) exist and
  // none publish a live price yet. Omit from the user-facing catalogue so the UI
  // never shows BRENT with "—" price. WTI (index 96) covers oil exposure for now.
  { index: 98, symbol: "AMD-USD", display: "AMD/USD", base: "AMD", category: "stocks", pythId: "3622e381dbca2efd1859253763b1adc63f7f9abb8e76da1aa8e638a57ccde93e" },
  { index: 99, symbol: "INTC-USD", display: "INTC/USD", base: "INTC", category: "stocks", pythId: "c1751e085ee292b8b3b9dd122a135614485a201c35dfc653553f0e28c1baf3ff" },
  { index: 100, symbol: "MU-USD", display: "MU/USD", base: "MU", category: "stocks", pythId: "152244dc24665ca7dd3f257b8f442dc449b6346f48235b7b229268cb770dda2d" },
  { index: 101, symbol: "SNDK-USD", display: "SNDK/USD", base: "SNDK", category: "stocks", pythId: "c86a1f20cd7d5d07932baea30bcd8e479b775c4f51f82526bf1de6dc79fa3f76" },
];

export const PAIR_BY_INDEX: Record<number, PairDef> = Object.fromEntries(
  PAIRS.map((p) => [p.index, p]),
);

// --- Live price cache (Pyth Hermes) -------------------------------------------
const HERMES = "https://hermes.pyth.network";
type MarketPrice = { index: number; price: number | null; change24h: number | null };

let cache: { ts: number; data: MarketPrice[] } | null = null;
const TTL_MS = 30_000;

export async function fetchMarketPrices(): Promise<MarketPrice[]> {
  if (cache && Date.now() - cache.ts < TTL_MS) return cache.data;

  const withPyth = PAIRS.filter((p) => p.pythId);
  const out: MarketPrice[] = PAIRS.map((p) => ({ index: p.index, price: null, change24h: null }));
  const stripped = (s: string) => s.toLowerCase().replace(/^0x/, "");
  const byHexId = new Map(withPyth.map((p) => [stripped(p.pythId!), p]));
  let okCount = 0;

  for (let i = 0; i < withPyth.length; i += 30) {
    const slice = withPyth.slice(i, i + 30);
    const ids = slice.map((p) => `ids%5B%5D=${p.pythId!}`).join("&");
    const url = `${HERMES}/v2/updates/price/latest?${ids}&encoding=hex&parsed=true&ignore_invalid_price_ids=true`;
    try {
      const res = await fetch(url, { headers: { "user-agent": "basefun-indexer/1.0" } });
      if (!res.ok) {
        console.warn(`[markets] hermes ${res.status} for chunk ${i}`);
        continue;
      }
      const json = (await res.json()) as {
        parsed?: {
          id: string;
          price: { price: string; expo: number; conf: string; publish_time: number };
          ema_price?: { price: string; expo: number; publish_time?: number };
        }[];
      };
      const parsed = json.parsed ?? [];
      for (const p of parsed) {
        const pair = byHexId.get(stripped(p.id));
        if (!pair) continue;
        // publish_time=0 means the feed exists on-chain but has never published a price.
        // Treat as unavailable so the UI doesn't show $0.00 / NULL %.
        if (!p.price.publish_time || Number(p.price.publish_time) === 0) continue;
        const price = Number(p.price.price) * Math.pow(10, p.price.expo);
        if (price <= 0) continue;
        const ema = p.ema_price ? Number(p.ema_price.price) * Math.pow(10, p.ema_price.expo) : null;
        const change = ema && ema > 0 ? ((price - ema) / ema) * 100 : null;
        const target = out.find((x) => x.index === pair.index);
        if (target) { target.price = price; target.change24h = change; okCount++; }
      }
    } catch (err) {
      console.warn(`[markets] hermes fetch failed chunk ${i}:`, (err as Error).message);
    }
  }
  console.log(`[markets] refreshed ${okCount}/${withPyth.length} prices from Hermes`);
  cache = { ts: Date.now(), data: out };
  return out;
}
