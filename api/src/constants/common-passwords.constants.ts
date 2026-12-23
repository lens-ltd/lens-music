/**
 * Common passwords of ten characters or more, lower case. Shorter ones are
 * refused by length. `passwordProblem` also compares without trailing digits
 * and symbols, and with look-alike characters read as letters.
 */
export const COMMON_PASSWORDS = new Set([
  '0123456789', '1234567890', '12345678910', '123456789a', '123456789q', '1234567891', '0987654321', '9876543210',
  '1111111111', '0000000000', '1212121212', '1122334455', '1q2w3e4r5t', '1q2w3e4r5t6y', '1qaz2wsx3edc', 'q1w2e3r4t5',
  'q1w2e3r4t5y6', 'zaq12wsxcde3', 'qazwsxedcrfv', 'qwertyuiop', 'qwerty12345', 'qwerty123456', 'qwertyqwerty',
  'asdfghjkl', 'asdfghjkl1', 'zxcvbnm123', 'azertyuiop', 'abcdefghij', 'abcdefghijk', 'abcd123456', 'abc1234567',
  'aaaaaaaaaa', 'password', 'passwordpassword', 'mypassword', 'newpassword', 'yourpassword', 'thepassword',
  'changeme', 'changemenow', 'changepassword', 'letmein', 'letmeinnow', 'welcome', 'welcomehome', 'welcomeback',
  'administrator', 'adminadmin', 'administrador', 'superadmin', 'rootroot', 'testtest', 'testpassword', 'temporary',
  'iloveyou', 'iloveyouforever', 'iloveyousomuch', 'iloveyoubaby', 'motdepasse', 'monmotdepasse', 'jetaimejetaime',
  'football', 'footballfan', 'basketball', 'baseball', 'liverpool', 'liverpoolfc', 'manchester', 'manchesterunited',
  'chelseafc', 'arsenalfc', 'barcelona', 'fcbarcelona', 'realmadrid', 'juventusfc', 'christopher', 'alexander',
  'elizabeth', 'sunshine', 'princess', 'superman', 'spiderman', 'batmanbatman', 'starwars', 'pokemonpokemon',
  'computer', 'internet', 'samsung', 'microsoft', 'facebook', 'instagram', 'whatsapp', 'godisgood', 'jesuschrist',
  'jesusislord', 'blessed', 'thankyoujesus', 'thankyoulord', 'freedomfreedom', 'secretsecret', 'topsecret',
  'butterfly', 'chocolate', 'strawberry', 'watermelon', 'blackberry', 'cinderella', 'snoopydog', 'michaeljackson',
  'lensmusic', 'lensmusicadmin', 'kigalirwanda', 'rwandarwanda', 'kigali', 'rwanda', 'musicmusic', 'musiclover',
  'ilovemusic', 'ihatepasswords', 'nopassword', 'trustno1trustno1', 'whatever', 'dragondragon', 'masterkey',
  'mustangmustang', 'access14', 'monkeymonkey', 'shadowshadow', 'passw0rdpassw0rd', 'correcthorsebatterystaple',
]);
