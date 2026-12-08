// =====================================================================================================
//  MUSIC: the only file you edit to change the music.  It holds nothing but the two lists below.
//  (The code that plays it is in playMusic.js.)
//
//  The soundtrack is played from YouTube, so nothing is uploaded to GitHub.  If a link below is left as it
//  is (with the ...) or a list is empty, that situation simply has no music and the game works as normal.
//  Please keep every line starting with "export const", and keep the quotation marks and commas.
// =====================================================================================================


// -----------------------------------------------------------------------------------------------------
//  SECTION 1: which tracks play where.
//  Each list holds the names of tracks from section 2.  Every time the situation begins, one name is
//  picked at random.  A list with one name always plays that track (and the skip button is greyed out);
//  with two or more the skip button moves to another one of the same list, never outside it.
//  The same track may appear in several lists.
// -----------------------------------------------------------------------------------------------------

export const menuMusic = ["t1", "t7"]
export const lobbyMusic = ["t4", "t10", "t20"]
export const changelogMusic = ["t18"]
export const leaderboardMusic = ["t17"]
export const creditsMusic = ["t4"]

export const seiAmTiefstenMusic = ["t9", "t16", "t22"]
export const heißeKartoffelMusic = ["t2", "t8", "t19"]
export const soVielWieMöglichMusic = ["t5", "t12", "t13"]

// -----------------------------------------------------------------------------------------------------
//  SECTION 2: the tracks.  Paste the address of a YouTube video between the quotation marks.
//  (A normal video address, a youtu.be short link or an embed link all work.  The video must allow
//  embedding; if it does not, it is skipped.)  Add as many as you like: t14, t15 ...
// -----------------------------------------------------------------------------------------------------

export const t1 = "https://youtu.be/wrnnPV2o580";
export const t2 = "https://youtu.be/CM54S1_G2QQ";
export const t3 = ""; // not used
export const t4 = "https://youtu.be/3qgctkXndMU";
export const t5 = "https://youtu.be/CG-Jnjqmjko";
export const t6 = ""  // not used
export const t7 = "https://youtu.be/i1q1aI3LAw4";
export const t8 = "https://youtu.be/AtvscQUlR7A";
export const t9 = "https://youtu.be/C1cUPFeZJQ0";
export const t10 = "https://youtu.be/9Hb4cNsQcqQ";
export const t11 = ""; // not used
export const t12 = "https://youtu.be/vPATE0mcZBs";
export const t13 = "https://youtu.be/NloOVRme4Jg";
export const t14 = ""; // not used
export const t15 = ""; // not used
export const t16 = "https://youtu.be/cz5pBTOYCFw";
export const t17 = "https://youtu.be/tewgSnHlwu8";
export const t18 = "https://youtu.be/DCxsL0Tm--M";
export const t19 = "https://youtu.be/_6wdmjQSc1c";
export const t20 = "https://youtu.be/t0LFe6UQDMs";
export const t21 = ""; // not used
export const t22 = "https://youtu.be/ppDX1jgS7Cs";