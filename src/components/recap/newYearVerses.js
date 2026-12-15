// "Draw your verse for the new year": encouraging KJV verses, kept short enough
// to fit the share picture. Each reader always draws the same one for a year.

export const NEW_YEAR_VERSES = [
  { text: 'For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end.', ref: 'Jeremiah 29:11' },
  { text: 'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles…', ref: 'Isaiah 40:31' },
  { text: 'Trust in the LORD with all thine heart; and lean not unto thine own understanding.', ref: 'Proverbs 3:5' },
  { text: 'In all thy ways acknowledge him, and he shall direct thy paths.', ref: 'Proverbs 3:6' },
  { text: 'I can do all things through Christ which strengtheneth me.', ref: 'Philippians 4:13' },
  { text: 'Be strong and of a good courage… for the LORD thy God is with thee whithersoever thou goest.', ref: 'Joshua 1:9' },
  { text: 'Behold, I will do a new thing; now it shall spring forth; shall ye not know it?', ref: 'Isaiah 43:19' },
  { text: 'Commit thy way unto the LORD; trust also in him; and he shall bring it to pass.', ref: 'Psalm 37:5' },
  { text: 'And we know that all things work together for good to them that love God…', ref: 'Romans 8:28' },
  { text: 'Therefore if any man be in Christ, he is a new creature: old things are passed away; behold, all things are become new.', ref: '2 Corinthians 5:17' },
  { text: '…he which hath begun a good work in you will perform it until the day of Jesus Christ.', ref: 'Philippians 1:6' },
  { text: 'Thou wilt shew me the path of life: in thy presence is fulness of joy…', ref: 'Psalm 16:11' },
  { text: 'But seek ye first the kingdom of God, and his righteousness; and all these things shall be added unto you.', ref: 'Matthew 6:33' },
  { text: 'Thy word is a lamp unto my feet, and a light unto my path.', ref: 'Psalm 119:105' },
  { text: 'Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee…', ref: 'Isaiah 41:10' },
  { text: 'The LORD bless thee, and keep thee: The LORD make his face shine upon thee, and be gracious unto thee…', ref: 'Numbers 6:24-25' },
  { text: 'Be still, and know that I am God…', ref: 'Psalm 46:10' },
  { text: '…let us run with patience the race that is set before us.', ref: 'Hebrews 12:1' },
  { text: 'And let us not be weary in well doing: for in due season we shall reap, if we faint not.', ref: 'Galatians 6:9' },
  { text: 'The LORD thy God in the midst of thee is mighty; he will save, he will rejoice over thee with joy…', ref: 'Zephaniah 3:17' },
  { text: 'So teach us to number our days, that we may apply our hearts unto wisdom.', ref: 'Psalm 90:12' },
  { text: 'Now the God of hope fill you with all joy and peace in believing, that ye may abound in hope…', ref: 'Romans 15:13' },
  { text: 'And the LORD, he it is that doth go before thee; he will be with thee, he will not fail thee, neither forsake thee…', ref: 'Deuteronomy 31:8' },
  { text: 'This is the day which the LORD hath made; we will rejoice and be glad in it.', ref: 'Psalm 118:24' },
  { text: 'If any of you lack wisdom, let him ask of God, that giveth to all men liberally… and it shall be given him.', ref: 'James 1:5' },
  { text: '…what doth the LORD require of thee, but to do justly, and to love mercy, and to walk humbly with thy God?', ref: 'Micah 6:8' },
  { text: 'And whatsoever ye do, do it heartily, as to the Lord, and not unto men.', ref: 'Colossians 3:23' },
  { text: 'The LORD is my light and my salvation; whom shall I fear?', ref: 'Psalm 27:1' },
  { text: 'I am the vine, ye are the branches: He that abideth in me, and I in him, the same bringeth forth much fruit…', ref: 'John 15:5' },
  { text: 'I will instruct thee and teach thee in the way which thou shalt go: I will guide thee with mine eye.', ref: 'Psalm 32:8' },
];

// The same reader gets the same verse for a given year, on any device.
export function newYearVerseFor(userId, year) {
  const seed = `${userId || 'reader'}:${year}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return NEW_YEAR_VERSES[(hash >>> 0) % NEW_YEAR_VERSES.length];
}
