/**
 * Kite's lines in an exercise's Guard step are composed from the student's
 * design, so each wording is its own recording, named by its words. A changed
 * wording names a new recording, which the recordings test then finds missing.
 */
// FNV-1a: a short, stable name for a wording, the same in the browser and in Node.
function digest(text) {
  let hash = 0x811c9dc5;
  for (const char of text) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** The recording of a line whose words may change: `prefix` and a digest of `text`. */
export function wordsClip(prefix, text) {
  return prefix + '-' + digest(text);
}

/** The recording that speaks `text` in Kite's voice. */
export function kiteClip(text) {
  return wordsClip('kite', text);
}

// Kite's recordings on disk (assets/voidbound/speech/kite-*.mp3), by clip name. The recordings test keeps this list
// equal to the files, so the game knows without a request which of his wordings has a voice.
const recordedKiteClips = new Set([
  // Kite's voice (scripts/render_kite_voice.py): begin
  'kite-004cdc16', 'kite-00c6cde2', 'kite-00dafbe6', 'kite-010cac89', 'kite-010e561a', 'kite-018f8ad5', 'kite-01d7efa4',
  'kite-02940afb', 'kite-0294223c', 'kite-03077366', 'kite-034b9e82', 'kite-03d98765', 'kite-04135586', 'kite-04640d75',
  'kite-04aed45c', 'kite-04b879e5', 'kite-04c45a83', 'kite-0583f606', 'kite-05a0b6b4', 'kite-0639d3e4', 'kite-06b9f749',
  'kite-06cc1ae0', 'kite-07163d34', 'kite-076d9310', 'kite-079e2376', 'kite-07a8be6f', 'kite-07fe7112', 'kite-08548d31',
  'kite-0894f6b7', 'kite-08ce6deb', 'kite-093fe1e4', 'kite-09a4cb8c', 'kite-09cae314', 'kite-09efea21', 'kite-0a447591',
  'kite-0a4f5731', 'kite-0b92c19b', 'kite-0c0934f7', 'kite-0cd40e84', 'kite-0ce018c0', 'kite-0d123569', 'kite-0d39b3c5',
  'kite-0d912578', 'kite-0d986bbb', 'kite-0e00affc', 'kite-0e2221bd', 'kite-0e53bd3f', 'kite-0e7b1415', 'kite-0eb62c4e',
  'kite-0eb8c2a9', 'kite-0f206129', 'kite-0f2527de', 'kite-0f2fb489', 'kite-0f35cab4', 'kite-0f436817', 'kite-0f572c2e',
  'kite-0f5acd38', 'kite-0f7e3b99', 'kite-0fbaa509', 'kite-0fe414e0', 'kite-0ff35e31', 'kite-104d59e5', 'kite-107d637b',
  'kite-109085d9', 'kite-11fed067', 'kite-1295ea78', 'kite-129fe6e3', 'kite-12c17314', 'kite-13127d56', 'kite-141a13fb',
  'kite-1438e9a1', 'kite-149636ec', 'kite-14d3b573', 'kite-14d8a0d6', 'kite-150d5fd4', 'kite-156bb6b1', 'kite-1571c710',
  'kite-17096a84', 'kite-1754629e', 'kite-1801347e', 'kite-18497bbf', 'kite-187be27e', 'kite-19511415', 'kite-19b3435d',
  'kite-19d40123', 'kite-1a653a18', 'kite-1a8483d8', 'kite-1a91bde9', 'kite-1acca7d5', 'kite-1b36aa9e', 'kite-1b4a6cc7',
  'kite-1b57a629', 'kite-1bea7472', 'kite-1bfbcdbb', 'kite-1c0f57ea', 'kite-1c384139', 'kite-1c6db48b', 'kite-1c823579',
  'kite-1cd8ba9c', 'kite-1d693a2a', 'kite-1dafc449', 'kite-1e39404e', 'kite-1e5deb83', 'kite-1e5f8907', 'kite-1e840c7c',
  'kite-1f266930', 'kite-1f641b1e', 'kite-1fc9dcbb', 'kite-1fcdf350', 'kite-1fd65ebc', 'kite-201a1984', 'kite-208acd51',
  'kite-20d238c8', 'kite-20f2c1f2', 'kite-20fc40c0', 'kite-20ff6edb', 'kite-21db728e', 'kite-2234e5a3', 'kite-226a64e7',
  'kite-22cb2d9b', 'kite-2421619c', 'kite-24487b88', 'kite-24e4a8cc', 'kite-254d6c16', 'kite-2674af2e', 'kite-26b825df',
  'kite-26bf1d1f', 'kite-26ffe7fc', 'kite-28077bae', 'kite-288abe2f', 'kite-28e11ab3', 'kite-29d38fb9', 'kite-29f88c03',
  'kite-2a80fd1e', 'kite-2adb5266', 'kite-2b3b2792', 'kite-2b57457d', 'kite-2bdc749a', 'kite-2c2dfd5a', 'kite-2c52b5aa',
  'kite-2ce1a073', 'kite-2db119c5', 'kite-2e33cebe', 'kite-2e8dccf1', 'kite-2ecda478', 'kite-2ef4e2ef', 'kite-2f64fac4',
  'kite-2ff98887', 'kite-30273e1b', 'kite-30333da7', 'kite-30704f19', 'kite-307740d9', 'kite-30c67f77', 'kite-3121a6ea',
  'kite-31308a64', 'kite-3134f981', 'kite-317c36e7', 'kite-322d8c07', 'kite-32426145', 'kite-33666a5f', 'kite-34164927',
  'kite-34b933d0', 'kite-34e19762', 'kite-352e0d51', 'kite-35eaf686', 'kite-35eff4ad', 'kite-365cee88', 'kite-36bfe8b7',
  'kite-36c50d3e', 'kite-36fe2175', 'kite-3773f42b', 'kite-377ced8f', 'kite-37869063', 'kite-37bedc3a', 'kite-37cdb9d1',
  'kite-38837bbc', 'kite-38b7e3bc', 'kite-3948c248', 'kite-39561156', 'kite-39b2f652', 'kite-39bab248', 'kite-39cb810e',
  'kite-3ad3810d', 'kite-3aefe70d', 'kite-3b5f4555', 'kite-3c3b6e06', 'kite-3d04255d', 'kite-3d68f6ed', 'kite-3dfc316b',
  'kite-3e5bab8d', 'kite-3e626e01', 'kite-3eb95636', 'kite-3f114886', 'kite-3f8828f5', 'kite-3fac3e85', 'kite-3fc3db4f',
  'kite-40025eb2', 'kite-400ccea3', 'kite-4056bd55', 'kite-408f3158', 'kite-40a2cdce', 'kite-4103934e', 'kite-413309da',
  'kite-415d352f', 'kite-417330c5', 'kite-41a811a2', 'kite-424df664', 'kite-43d2d82f', 'kite-445911a6', 'kite-44dfd877',
  'kite-4517c8cf', 'kite-45713b69', 'kite-46a0ecef', 'kite-46d602cd', 'kite-474b9386', 'kite-4759359a', 'kite-47a05724',
  'kite-4808b3e7', 'kite-488d69e2', 'kite-48b59ee1', 'kite-4930543c', 'kite-497266b3', 'kite-4a03ec43', 'kite-4a20e184',
  'kite-4b15b49e', 'kite-4b846028', 'kite-4c299815', 'kite-4c7eebc6', 'kite-4d293eda', 'kite-4d8e84b5', 'kite-4dc5351c',
  'kite-4dd233a1', 'kite-4e178562', 'kite-4e3b6b85', 'kite-4e9b935b', 'kite-4eac580a', 'kite-4ec1a0d2', 'kite-4ed29084',
  'kite-4fbce725', 'kite-501d076f', 'kite-50a7cd0a', 'kite-50ac313c', 'kite-511ea612', 'kite-51c27d68', 'kite-523384b7',
  'kite-524acc04', 'kite-529b66e6', 'kite-529be232', 'kite-53f32499', 'kite-54613ed0', 'kite-54a488b4', 'kite-54fbca5f',
  'kite-551d922b', 'kite-5563b458', 'kite-55be4859', 'kite-55f7b4fb', 'kite-569ddabe', 'kite-56f481ff', 'kite-57305027',
  'kite-57963560', 'kite-579994a4', 'kite-57b0146a', 'kite-5850327e', 'kite-58598e23', 'kite-586ca8fe', 'kite-58b4cff0',
  'kite-59096eeb', 'kite-59642e62', 'kite-59d9354b', 'kite-5a40c8ce', 'kite-5accf078', 'kite-5ad5438a', 'kite-5aece2a4',
  'kite-5b113b36', 'kite-5b7aa395', 'kite-5bcdb58d', 'kite-5be60610', 'kite-5c434d19', 'kite-5c6bd352', 'kite-5ccf5e79',
  'kite-5d2d7925', 'kite-5da77418', 'kite-5dcf4b8d', 'kite-5e2d3da6', 'kite-5f3c2143', 'kite-5f443edd', 'kite-5f834289',
  'kite-5fd7adfb', 'kite-5ff54f11', 'kite-60096b86', 'kite-60177f34', 'kite-60ae8ea4', 'kite-60c8c44e', 'kite-6169695f',
  'kite-62049a63', 'kite-62611849', 'kite-62c64c62', 'kite-630b3a7d', 'kite-639af1fc', 'kite-63f35605', 'kite-64413b50',
  'kite-6465fe01', 'kite-64b4140c', 'kite-64bc22e1', 'kite-64f11984', 'kite-660fe80b', 'kite-66370234', 'kite-6692f146',
  'kite-678b0299', 'kite-67ad5630', 'kite-6867f56a', 'kite-6911c137', 'kite-691a64c2', 'kite-69c8c33c', 'kite-69e54d27',
  'kite-6ad262fc', 'kite-6ad64ab0', 'kite-6b53b1f3', 'kite-6b92bdc6', 'kite-6c5d341e', 'kite-6ce72e7d', 'kite-6ce84948',
  'kite-6d389d2a', 'kite-6d848f5e', 'kite-6e731eb1', 'kite-6ed13b5c', 'kite-6fe1fdbb', 'kite-7081328c', 'kite-70847b19',
  'kite-7093e425', 'kite-70a485ee', 'kite-70fd0989', 'kite-712a32f8', 'kite-71431b7d', 'kite-71a12472', 'kite-71adca09',
  'kite-724ba561', 'kite-7252e916', 'kite-72c97f90', 'kite-731aba31', 'kite-731d5866', 'kite-7458a081', 'kite-753a9dbd',
  'kite-758cee8a', 'kite-7605bc5d', 'kite-768256d3', 'kite-769e50bf', 'kite-76d36a3a', 'kite-76d6f75e', 'kite-7705ced6',
  'kite-771f8456', 'kite-77fb75ea', 'kite-7816c9fb', 'kite-784ffac6', 'kite-7895681d', 'kite-78d1545b', 'kite-78ea0d2c',
  'kite-7901c203', 'kite-7913fc79', 'kite-79292c37', 'kite-795d84ba', 'kite-796f6e9c', 'kite-79edb7a0', 'kite-7a6b2aa8',
  'kite-7a7f8bd8', 'kite-7a82d73f', 'kite-7a86b523', 'kite-7afb030c', 'kite-7b19d816', 'kite-7b97aac5', 'kite-7bd75009',
  'kite-7c2c45c5', 'kite-7c7f6479', 'kite-7c82b318', 'kite-7c8a3a0a', 'kite-7d2bf8b5', 'kite-7d5f2380', 'kite-7d864d9f',
  'kite-7e72591e', 'kite-7f4db276', 'kite-7fd743b8', 'kite-804d506f', 'kite-80e70c75', 'kite-82056848', 'kite-821b1fd6',
  'kite-8242a8e1', 'kite-82cb6411', 'kite-8309bf38', 'kite-8347738d', 'kite-8354b503', 'kite-83c65035', 'kite-83cda9d3',
  'kite-83dae1b2', 'kite-840c7b90', 'kite-841563b1', 'kite-84af4780', 'kite-84d530e8', 'kite-84f9f60e', 'kite-8518885c',
  'kite-85a6dc64', 'kite-861ed46a', 'kite-8675bea4', 'kite-8751c6d9', 'kite-87941b03', 'kite-880be03f', 'kite-8840b8cb',
  'kite-8858d9d5', 'kite-886bf48a', 'kite-88ee66bf', 'kite-890360f0', 'kite-89976bf2', 'kite-89b6c893', 'kite-89f170a8',
  'kite-8adc7a84', 'kite-8bc35054', 'kite-8c66fcc4', 'kite-8c8b7c27', 'kite-8cafb629', 'kite-8d05889c', 'kite-8d5859ab',
  'kite-8d58dd17', 'kite-8d941f73', 'kite-8db206d7', 'kite-8f5e3ae8', 'kite-8f7e6123', 'kite-90ca8966', 'kite-9118b7d2',
  'kite-92299d37', 'kite-92330594', 'kite-928012bb', 'kite-92de8a30', 'kite-93fdc83c', 'kite-9407ce84', 'kite-943d215a',
  'kite-944bcf38', 'kite-94c2ca49', 'kite-953afb9a', 'kite-9588160f', 'kite-95a5a788', 'kite-95b5fdab', 'kite-95d1f533',
  'kite-9601621a', 'kite-9638be54', 'kite-965405b2', 'kite-97171200', 'kite-9736c751', 'kite-973d18ce', 'kite-975735ea',
  'kite-97ab086c', 'kite-97c1ba3d', 'kite-9837dd38', 'kite-986b580e', 'kite-993d9de1', 'kite-99775bfb', 'kite-99e4fabc',
  'kite-9a125b81', 'kite-9a8140a0', 'kite-9abe8dc9', 'kite-9aef9611', 'kite-9b2a2dda', 'kite-9b30c3f8', 'kite-9ba543de',
  'kite-9bfa491a', 'kite-9bfd98c6', 'kite-9d67398d', 'kite-9d94caec', 'kite-9e42ce2a', 'kite-9e57f477', 'kite-9e76dc09',
  'kite-9ef662be', 'kite-9f14773e', 'kite-9f409d67', 'kite-9f7a0272', 'kite-a134890d', 'kite-a1cd1607', 'kite-a2b0d2f1',
  'kite-a2c42310', 'kite-a45a8a9b', 'kite-a4722d53', 'kite-a49093ec', 'kite-a4e46424', 'kite-a5e4d29e', 'kite-a6304c31',
  'kite-a63ff2cc', 'kite-a65af01e', 'kite-a6e7f93c', 'kite-a792a3b9', 'kite-a79fc667', 'kite-a7b0b72e', 'kite-a7df01dc',
  'kite-a8e804d6', 'kite-a9300796', 'kite-a9a45cd7', 'kite-aa0f86ad', 'kite-aaaaa52a', 'kite-ab0bdd27', 'kite-ab3d5878',
  'kite-ab6d9b9d', 'kite-abdc86f0', 'kite-ac723b0f', 'kite-accc9ced', 'kite-acd9930d', 'kite-ad0c5ab5', 'kite-ad0d51e7',
  'kite-adbf0e55', 'kite-adc1e62d', 'kite-ae1f263a', 'kite-ae29a70c', 'kite-ae696d1e', 'kite-aec0f647', 'kite-aec91001',
  'kite-af68d274', 'kite-af7bb3e7', 'kite-af9737a6', 'kite-afeacae3', 'kite-b09fa98b', 'kite-b0edbfd1', 'kite-b0f78770',
  'kite-b185b6a5', 'kite-b210be3e', 'kite-b22d5638', 'kite-b23bf589', 'kite-b2c4dc0e', 'kite-b31a2eb3', 'kite-b32bc2ee',
  'kite-b34066aa', 'kite-b356c829', 'kite-b395cc7d', 'kite-b3ae5773', 'kite-b47544a3', 'kite-b4a04a93', 'kite-b500d334',
  'kite-b50cf26c', 'kite-b5a75df6', 'kite-b5e81c49', 'kite-b7265c8c', 'kite-b72c20fd', 'kite-b780eff1', 'kite-b78d296b',
  'kite-b7df750d', 'kite-b7e10b0c', 'kite-b8a13b66', 'kite-b8e934fe', 'kite-b8fa0027', 'kite-b91beffa', 'kite-b952e7fb',
  'kite-b97048e3', 'kite-b990a833', 'kite-b9b8e6cf', 'kite-b9ed54d4', 'kite-ba20bf93', 'kite-ba68606e', 'kite-bae7a9b1',
  'kite-bb2e0449', 'kite-bb3768e1', 'kite-bbd13600', 'kite-bc127d97', 'kite-bc2cff41', 'kite-bc73d308', 'kite-bc7c208c',
  'kite-bc964f16', 'kite-bcb1901e', 'kite-bcd404a0', 'kite-bcf9c8dd', 'kite-bd60f916', 'kite-bd974e2f', 'kite-be0cc4f6',
  'kite-be50f64f', 'kite-be954a73', 'kite-bee0be56', 'kite-bf11e97c', 'kite-bf1e9e0b', 'kite-bf1ff601', 'kite-bf616bfd',
  'kite-bf6842f1', 'kite-c03ebc06', 'kite-c07364a9', 'kite-c1e24c68', 'kite-c26a47b6', 'kite-c294d7f6', 'kite-c2b469a1',
  'kite-c2d9bb86', 'kite-c2f1a243', 'kite-c3101d2c', 'kite-c35f6e95', 'kite-c3c3346e', 'kite-c43d6e2a', 'kite-c4500aca',
  'kite-c48b9d25', 'kite-c4aa7819', 'kite-c4b4ccbd', 'kite-c57a9600', 'kite-c5c8f174', 'kite-c6f98e2d', 'kite-c71449f2',
  'kite-c742541d', 'kite-c7633abf', 'kite-c7a6812a', 'kite-c8256fc9', 'kite-c8f1fe39', 'kite-c91698a2', 'kite-c979324b',
  'kite-c986f22d', 'kite-ca90d108', 'kite-cb5c0ca8', 'kite-cba64bae', 'kite-cbfe14be', 'kite-cddd88fe', 'kite-ce12667d',
  'kite-ce3c3d34', 'kite-ce46face', 'kite-ce76fb89', 'kite-cf188a55', 'kite-cf727cf7', 'kite-cf7c067e', 'kite-cf9394f3',
  'kite-d037f9b0', 'kite-d04b9810', 'kite-d087a7cf', 'kite-d0e18095', 'kite-d12e3708', 'kite-d1b24961', 'kite-d1f881dc',
  'kite-d200e97f', 'kite-d261bfc1', 'kite-d2efdb1a', 'kite-d31dbc0b', 'kite-d348f1f0', 'kite-d36b8002', 'kite-d3ec5350',
  'kite-d43d1133', 'kite-d515d6b9', 'kite-d51fec20', 'kite-d56b4c2c', 'kite-d595afe7', 'kite-d5b085d5', 'kite-d7265242',
  'kite-d792cc93', 'kite-d7c4874b', 'kite-d91d26cd', 'kite-d980c968', 'kite-d9dff752', 'kite-db04b27b', 'kite-db66998b',
  'kite-db9f54a0', 'kite-dba43a3a', 'kite-dbec71ed', 'kite-dc5586e4', 'kite-dc692296', 'kite-dcefeb17', 'kite-dd20821e',
  'kite-dd4b9aec', 'kite-de058ae9', 'kite-de08f234', 'kite-de4cbb05', 'kite-de8bcbb0', 'kite-de90a01d', 'kite-def40c8c',
  'kite-df03965c', 'kite-df526be5', 'kite-dffd471f', 'kite-e0858e9f', 'kite-e1a9fec2', 'kite-e261be79', 'kite-e2a8b1f1',
  'kite-e3aa99f6', 'kite-e3b0f8a8', 'kite-e3cb96d9', 'kite-e3e18e5a', 'kite-e3f96a3f', 'kite-e4a3061d', 'kite-e4baee63',
  'kite-e57b32e6', 'kite-e5a94383', 'kite-e5aad076', 'kite-e5af02ff', 'kite-e5b55866', 'kite-e61fcd3a', 'kite-e72d514c',
  'kite-e76df5f4', 'kite-e8135be1', 'kite-e8b15b2e', 'kite-e8bacbcf', 'kite-e95ed91a', 'kite-e968c0f0', 'kite-e97ed1f1',
  'kite-e981313a', 'kite-e9db2fd9', 'kite-ea1b25da', 'kite-ea88e1f9', 'kite-eada4aff', 'kite-eb8c825f', 'kite-ecd69c63',
  'kite-ece431a7', 'kite-ecee0b0c', 'kite-ed146a73', 'kite-ed5c83d9', 'kite-ed72cd11', 'kite-ee0f8121', 'kite-ee51e4a7',
  'kite-ee633f9e', 'kite-ee7b4de3', 'kite-ef326252', 'kite-efbb58c4', 'kite-efcdfe39', 'kite-efe831cf', 'kite-f0b2c834',
  'kite-f1587d61', 'kite-f27a42e7', 'kite-f28c9c14', 'kite-f292a159', 'kite-f2982499', 'kite-f2ae13ef', 'kite-f2e12aad',
  'kite-f394389e', 'kite-f43b8e12', 'kite-f455784f', 'kite-f50770b6', 'kite-f510d9ac', 'kite-f52a8fe0', 'kite-f53beabd',
  'kite-f5512a2c', 'kite-f59af8e8', 'kite-f5c5e1b0', 'kite-f5e1fe44', 'kite-f6421f34', 'kite-f660bc90', 'kite-f68e6462',
  'kite-f69c9f8c', 'kite-f7180c7c', 'kite-f7501026', 'kite-f799b472', 'kite-f84b8897', 'kite-f855f2f9', 'kite-f873a919',
  'kite-f89c8a2d', 'kite-f8a6d4dc', 'kite-f8b1caeb', 'kite-f93da270', 'kite-f956e26a', 'kite-fa101f72', 'kite-faa66e08',
  'kite-fac6b528', 'kite-fb5daa2c', 'kite-fb99819a', 'kite-fbd3f025', 'kite-fbe3d3c6', 'kite-fc102fa5', 'kite-fc8a2752',
  'kite-fce5205f', 'kite-fd36847d', 'kite-fdafed54', 'kite-fdb0d10e', 'kite-fdf6243e', 'kite-fdf74eb1', 'kite-fe02208c',
  'kite-fe06535d', 'kite-fe1170bb', 'kite-fe85c76c', 'kite-fed361fe', 'kite-ff3a2f73', 'kite-ff5f4b2a', 'kite-ff80f2bc',
  'kite-ff9cdaef',
  // Kite's voice: end
  // Kite's correction when a controller reaches the fans within 4 or 8 ticks, on either rail.
  // Kite's guide beside Dead Air, his console lines there and his corrections at every heartbeat timeout.
  'kite-00799835', 'kite-c20a9a53', 'kite-00acabe9', 'kite-01d4fb29', 'kite-02bb7eb5', 'kite-0560f40c', 'kite-06b09f41', 'kite-0716ee03', 'kite-07f77012', 'kite-08130ab1', 'kite-0b95d6d9',
  'kite-0bb978e8', 'kite-0e47da9c', 'kite-12d757cb', 'kite-13bbafb7',
  'kite-19685bf6', 'kite-1db0f39b', 'kite-1e021152', 'kite-20fd342e', 'kite-21591d44', 'kite-21cf89dc',
  'kite-24566d76', 'kite-26fc3f97', 'kite-2703135b', 'kite-27ca1c0c', 'kite-297fc8d0', 'kite-2a5ea3d5',
  'kite-2a66d3e3', 'kite-301abff6', 'kite-319acf89', 'kite-32f311d4', 'kite-34c7539b', 'kite-37c1311f', 'kite-39ea18d4', 'kite-3cb51a1e', 'kite-3cb598ae', 'kite-3e64f5cd',
  'kite-3f9d6663', 'kite-42aa31ac', 'kite-43bb355e', 'kite-44e5cde8', 'kite-4625c223', 'kite-4751e169',
  'kite-48a01665', 'kite-48d55538', 'kite-494ad6f9', 'kite-49724ad7', 'kite-4984143d', 'kite-4a7bdd34',
  'kite-4c22c407', 'kite-4ca568cb', 'kite-4fd3b88c', 'kite-51193c4b', 'kite-52848939', 'kite-52fafe57',
  'kite-53a465f2', 'kite-53ee8079', 'kite-54f884db', 'kite-57ebb93b', 'kite-58726f60',
  'kite-59f2c6ad', 'kite-5a2618b0', 'kite-5b356e6d', 'kite-5bc8248b', 'kite-5e15d310', 'kite-5f2a71b2',
  'kite-60bcfb96', 'kite-618a2739', 'kite-63257ec5', 'kite-652b6c77', 'kite-665e1317', 'kite-67f6503a',
  'kite-68166a82', 'kite-69781152', 'kite-69b4be4e', 'kite-6aaa28fa', 'kite-6b41060c', 'kite-6b4151a3',
  'kite-6cb2aa28', 'kite-708b40c7', 'kite-711f9655', 'kite-71eb3c9c', 'kite-72423ba0',
  'kite-73ddec54', 'kite-03f9fe24', 'kite-76ab62fa', 'kite-77169650', 'kite-776fb59f', 'kite-778dcf05',
  'kite-787af384', 'kite-79e17b57', 'kite-7cf3fde4', 'kite-7d0a189d', 'kite-7d7051db', 'kite-7e42d4d9',
  'kite-7eb84ccf', 'kite-7f0d54a5', 'kite-816e6e47', 'kite-8292e3fc', 'kite-848d972a', 'kite-857e424b',
  'kite-85b71992', 'kite-85ba507a', 'kite-889a8303', 'kite-89f14e12', 'kite-8b7e0596', 'kite-8c68f287',
  'kite-8dfcbd5c', 'kite-8e9460a0', 'kite-90916c47', 'kite-91fff365', 'kite-933bd5c2', 'kite-9383a57a',
  'kite-94ceb363', 'kite-95b8d25b', 'kite-96734f31', 'kite-97b61d50', 'kite-9b73b1dd', 'kite-a04bac8d',
  'kite-a0e3b108', 'kite-a4e6f4e8', 'kite-a719d4d2', 'kite-a838f86e', 'kite-a99c49fb',
  'kite-af84fe21', 'kite-b1fbb7c3', 'kite-b4fb6df9', 'kite-b658ebd4', 'kite-bcfb7fa4',
  'kite-bd0153a8', 'kite-bed2be5e', 'kite-c02c25c3', 'kite-c30a9858', 'kite-c6c8511c', 'kite-ca01572c',
  'kite-ca74c8cb', 'kite-cac89694', 'kite-cbf6908d', 'kite-ce709b2f', 'kite-cf38d9ad', 'kite-cf909c41',
  'kite-cfc8733e', 'kite-d0d51cf5', 'kite-d2768d48', 'kite-d28a9252', 'kite-d30414cc', 'kite-d67be932', 'kite-d85afd57', 'kite-d895da25', 'kite-d8b6b002', 'kite-d8c387f9',
  'kite-d95b80fb', 'kite-da319f03', 'kite-dbbb7820', 'kite-deed6652', 'kite-df7b54ef', 'kite-e6361f88',
  'kite-e8ac7ca7', 'kite-e8d78fd2', 'kite-ea8a37a1', 'kite-eac67d55', 'kite-eba71e07', 'kite-eca7d1b9',
  'kite-ee91b5a2', 'kite-eed9668e', 'kite-f0abe14c', 'kite-f210d0d4', 'kite-f23be149',
  'kite-f291128d', 'kite-f438794f', 'kite-f6c0cbdb', 'kite-f7a36cec', 'kite-f825ceb6', 'kite-f92d814d', 'kite-fcb68833', 'kite-fd6d2250',
]);

/**
 * Whether the line at `path` of a guide (guide.mjs guideLines) is one Kite says: his overview, each beat, the
 * backgrounds with their closing questions and answers, his follow-up answers and the sentences of "Where are we?".
 * Names, book links, the student's own choices and questions are text.
 */
export const spokenGuidePath = path =>
  /^(overview\.|problem\.|screens\.|stops\.[^.]+\.(see|todo|showed|why|yours|retry|showMe)$|concepts\.[^.]+\.(text|check|check\.\d+\.feedback)$|followUps\.[^.]+\.answer$)/.test(path);

/** Kite's clip names that have a recording. */
export const kiteRecordings = () => [...recordedKiteClips];

/**
 * Whether Kite's line `text` can be played: a recording exists for these exact words. A line without one is shown as
 * text only, with no voice control. Every view that shows a line of Kite's asks this.
 */
export function kiteVoiced(text) {
  return recordedKiteClips.has(kiteClip(text));
}

/** The recording of a crew member's check-in framing. */
export function checkInClip(text) {
  return wordsClip('checkin', text);
}

/** The recording of an exercise's payoff line. */
export function payoffClip(text) {
  return wordsClip('payoff', text);
}

// Kite's check question as recorded for Dead Air; a later exercise that asks it in the same words shares the clip.
const recordedCheckQuestion = 'Which check should I run before we go live?';

/**
 * Whether Kite's Guard line of `kind` ('patch' | 'question' | 'correction') is meant to be recorded, as the cast
 * script reads it. An exercise whose Guard lines are new marks its guard `unrecorded`; they are on-screen text until
 * the story script is recorded. Whether a wording can be played now is `kiteVoiced`.
 */
export function kiteRecorded(guard, kind, words) {
  return !guard.unrecorded || (kind === 'question' && words === recordedCheckQuestion);
}

/**
 * Each distinct wording Kite can say in the Guard step of `entry`'s exercise: `{ kind: 'patch' | 'question' |
 * 'correction', words }`, over every design that can reach Guard (`entry.design.guardedDesigns()`).
 */
export function guardLines(entry) {
  const { guard } = entry.content;
  const question = typeof guard.checkQuestion === 'function' ? guard.checkQuestion() : guard.checkQuestion;
  const lines = new Map([[question, { kind: 'question', words: question }]]);
  for (const { design, controls } of entry.design.guardedDesigns()) {
    const words = entry.guardWords(design, controls);
    const patchWords = guard.patchText(words);
    const correctionWords = guard.correction(words);
    lines.set(patchWords, { kind: 'patch', words: patchWords });
    lines.set(correctionWords, { kind: 'correction', words: correctionWords });
  }
  return [...lines.values()];
}
