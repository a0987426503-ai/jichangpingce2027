import { ArticleSchema, type ArticleRecord, type FaqItemRecord } from './schema-types';
import a001 from '../data/articles/jcpc-001.json';
import a002 from '../data/articles/jcpc-002.json';
import a003 from '../data/articles/jcpc-003.json';
import a004 from '../data/articles/jcpc-004.json';
import a005 from '../data/articles/jcpc-005.json';
import a006 from '../data/articles/jcpc-006.json';
import a007 from '../data/articles/jcpc-007.json';
import a008 from '../data/articles/jcpc-008.json';
import a009 from '../data/articles/jcpc-009.json';
import a010 from '../data/articles/jcpc-010.json';
import a011 from '../data/articles/jcpc-011.json';
import a012 from '../data/articles/jcpc-012.json';
import a013 from '../data/articles/jcpc-013.json';
import a014 from '../data/articles/jcpc-014.json';
import a015 from '../data/articles/jcpc-015.json';
import a016 from '../data/articles/jcpc-016.json';
import a017 from '../data/articles/jcpc-017.json';
import a018 from '../data/articles/jcpc-018.json';
import a019 from '../data/articles/jcpc-019.json';
import a020 from '../data/articles/jcpc-020.json';
import a021 from '../data/articles/jcpc-021.json';
import a022 from '../data/articles/jcpc-022.json';
import a023 from '../data/articles/jcpc-023.json';
import a024 from '../data/articles/jcpc-024.json';
import a025 from '../data/articles/jcpc-025.json';
import a026 from '../data/articles/jcpc-026.json';
import a027 from '../data/articles/jcpc-027.json';
import a028 from '../data/articles/jcpc-028.json';
import a029 from '../data/articles/jcpc-029.json';
import a030 from '../data/articles/jcpc-030.json';
import a031 from '../data/articles/jcpc-031.json';
import a032 from '../data/articles/jcpc-032.json';
import a033 from '../data/articles/jcpc-033.json';
import a034 from '../data/articles/jcpc-034.json';
import a035 from '../data/articles/jcpc-035.json';
import a036 from '../data/articles/jcpc-036.json';
import a037 from '../data/articles/jcpc-037.json';
import a038 from '../data/articles/jcpc-038.json';
import a039 from '../data/articles/jcpc-039.json';
import a040 from '../data/articles/jcpc-040.json';
import a041 from '../data/articles/jcpc-041.json';
import a042 from '../data/articles/jcpc-042.json';
import a043 from '../data/articles/jcpc-043.json';
import a044 from '../data/articles/jcpc-044.json';
import a045 from '../data/articles/jcpc-045.json';
import a046 from '../data/articles/jcpc-046.json';
import a047 from '../data/articles/jcpc-047.json';
import a048 from '../data/articles/jcpc-048.json';
import a049 from '../data/articles/jcpc-049.json';
import a050 from '../data/articles/jcpc-050.json';
import a051 from '../data/articles/jcpc-051.json';
import a052 from '../data/articles/jcpc-052.json';
import a053 from '../data/articles/jcpc-053.json';
import a054 from '../data/articles/jcpc-054.json';
import a055 from '../data/articles/jcpc-055.json';
import a056 from '../data/articles/jcpc-056.json';
import a057 from '../data/articles/jcpc-057.json';
import a058 from '../data/articles/jcpc-058.json';
import a059 from '../data/articles/jcpc-059.json';
import a060 from '../data/articles/jcpc-060.json';
import a061 from '../data/articles/jcpc-061.json';
import a062 from '../data/articles/jcpc-062.json';
import a063 from '../data/articles/jcpc-063.json';
import a064 from '../data/articles/jcpc-064.json';
import a065 from '../data/articles/jcpc-065.json';
import a066 from '../data/articles/jcpc-066.json';
import a067 from '../data/articles/jcpc-067.json';
import a068 from '../data/articles/jcpc-068.json';
import a069 from '../data/articles/jcpc-069.json';
import a070 from '../data/articles/jcpc-070.json';
import a071 from '../data/articles/jcpc-071.json';
import a072 from '../data/articles/jcpc-072.json';
import a073 from '../data/articles/jcpc-073.json';
import a074 from '../data/articles/jcpc-074.json';
import a075 from '../data/articles/jcpc-075.json';
import a076 from '../data/articles/jcpc-076.json';
import a077 from '../data/articles/jcpc-077.json';
import a078 from '../data/articles/jcpc-078.json';
import a079 from '../data/articles/jcpc-079.json';
import a080 from '../data/articles/jcpc-080.json';
import a081 from '../data/articles/jcpc-081.json';
import a082 from '../data/articles/jcpc-082.json';
import a083 from '../data/articles/jcpc-083.json';
import a084 from '../data/articles/jcpc-084.json';
import a085 from '../data/articles/jcpc-085.json';
import a086 from '../data/articles/jcpc-086.json';
import a087 from '../data/articles/jcpc-087.json';
import a088 from '../data/articles/jcpc-088.json';
import a089 from '../data/articles/jcpc-089.json';
import a090 from '../data/articles/jcpc-090.json';
import a091 from '../data/articles/jcpc-091.json';
import a092 from '../data/articles/jcpc-092.json';
import a093 from '../data/articles/jcpc-093.json';
import a094 from '../data/articles/jcpc-094.json';
import a095 from '../data/articles/jcpc-095.json';
import a096 from '../data/articles/jcpc-096.json';
import a097 from '../data/articles/jcpc-097.json';
import a098 from '../data/articles/jcpc-098.json';
import a099 from '../data/articles/jcpc-099.json';
import a100 from '../data/articles/jcpc-100.json';
import a101 from '../data/articles/jcpc-101.json';
import a102 from '../data/articles/jcpc-102.json';
import a103 from '../data/articles/jcpc-103.json';
import a104 from '../data/articles/jcpc-104.json';
import a105 from '../data/articles/jcpc-105.json';
import a106 from '../data/articles/jcpc-106.json';
import a107 from '../data/articles/jcpc-107.json';
import a108 from '../data/articles/jcpc-108.json';
import a109 from '../data/articles/jcpc-109.json';
import a110 from '../data/articles/jcpc-110.json';
import a111 from '../data/articles/jcpc-111.json';
import a112 from '../data/articles/jcpc-112.json';
import a113 from '../data/articles/jcpc-113.json';
import a114 from '../data/articles/jcpc-114.json';
import a115 from '../data/articles/jcpc-115.json';
import a116 from '../data/articles/jcpc-116.json';
import a117 from '../data/articles/jcpc-117.json';
import a118 from '../data/articles/jcpc-118.json';
import a119 from '../data/articles/jcpc-119.json';
import a120 from '../data/articles/jcpc-120.json';
import a121 from '../data/articles/jcpc-121.json';
import a122 from '../data/articles/jcpc-122.json';
import a123 from '../data/articles/jcpc-123.json';
import a124 from '../data/articles/jcpc-124.json';
import a125 from '../data/articles/jcpc-125.json';
import a126 from '../data/articles/jcpc-126.json';
import a127 from '../data/articles/jcpc-127.json';
import a128 from '../data/articles/jcpc-128.json';
import a129 from '../data/articles/jcpc-129.json';
import a130 from '../data/articles/jcpc-130.json';
import a131 from '../data/articles/jcpc-131.json';
import a132 from '../data/articles/jcpc-132.json';
import a133 from '../data/articles/jcpc-133.json';
import a134 from '../data/articles/jcpc-134.json';
import a135 from '../data/articles/jcpc-135.json';
import a136 from '../data/articles/jcpc-136.json';
import a137 from '../data/articles/jcpc-137.json';
import a138 from '../data/articles/jcpc-138.json';
import a139 from '../data/articles/jcpc-139.json';
import a140 from '../data/articles/jcpc-140.json';
import a141 from '../data/articles/jcpc-141.json';
import a142 from '../data/articles/jcpc-142.json';
import a143 from '../data/articles/jcpc-143.json';
import a144 from '../data/articles/jcpc-144.json';
import a145 from '../data/articles/jcpc-145.json';
import a146 from '../data/articles/jcpc-146.json';
import a147 from '../data/articles/jcpc-147.json';
import a148 from '../data/articles/jcpc-148.json';
import a149 from '../data/articles/jcpc-149.json';
import a150 from '../data/articles/jcpc-150.json';
import a151 from '../data/articles/jcpc-151.json';
import a152 from '../data/articles/jcpc-152.json';
import a153 from '../data/articles/jcpc-153.json';
import a154 from '../data/articles/jcpc-154.json';
import a155 from '../data/articles/jcpc-155.json';
import a156 from '../data/articles/jcpc-156.json';
import a157 from '../data/articles/jcpc-157.json';
import a158 from '../data/articles/jcpc-158.json';
import a159 from '../data/articles/jcpc-159.json';
import a160 from '../data/articles/jcpc-160.json';
import a161 from '../data/articles/jcpc-161.json';
import a162 from '../data/articles/jcpc-162.json';
import a163 from '../data/articles/jcpc-163.json';
import a164 from '../data/articles/jcpc-164.json';
import a165 from '../data/articles/jcpc-165.json';
import a166 from '../data/articles/jcpc-166.json';
import a167 from '../data/articles/jcpc-167.json';
import a168 from '../data/articles/jcpc-168.json';
import a169 from '../data/articles/jcpc-169.json';
import a170 from '../data/articles/jcpc-170.json';
import a171 from '../data/articles/jcpc-171.json';
import a172 from '../data/articles/jcpc-172.json';
import a173 from '../data/articles/jcpc-173.json';
import a174 from '../data/articles/jcpc-174.json';
import a175 from '../data/articles/jcpc-175.json';
import a176 from '../data/articles/jcpc-176.json';
import a177 from '../data/articles/jcpc-177.json';
import a178 from '../data/articles/jcpc-178.json';
import a179 from '../data/articles/jcpc-179.json';
import a180 from '../data/articles/jcpc-180.json';
import a181 from '../data/articles/jcpc-181.json';
import a182 from '../data/articles/jcpc-182.json';
import a183 from '../data/articles/jcpc-183.json';
import a184 from '../data/articles/jcpc-184.json';
import a185 from '../data/articles/jcpc-185.json';
import a186 from '../data/articles/jcpc-186.json';
import a187 from '../data/articles/jcpc-187.json';
import a188 from '../data/articles/jcpc-188.json';
import a189 from '../data/articles/jcpc-189.json';
import a190 from '../data/articles/jcpc-190.json';
import a191 from '../data/articles/jcpc-191.json';
import a192 from '../data/articles/jcpc-192.json';
import a193 from '../data/articles/jcpc-193.json';
import a194 from '../data/articles/jcpc-194.json';
import a195 from '../data/articles/jcpc-195.json';
import a196 from '../data/articles/jcpc-196.json';
import a197 from '../data/articles/jcpc-197.json';
import a198 from '../data/articles/jcpc-198.json';
import a199 from '../data/articles/jcpc-199.json';
import a200 from '../data/articles/jcpc-200.json';

const rawArticles = [
  a001, a002, a003, a004, a005, a006, a007, a008, a009, a010,
  a011, a012, a013, a014, a015, a016, a017, a018, a019, a020,
  a021, a022, a023, a024, a025, a026, a027, a028, a029, a030,
  a031, a032, a033, a034, a035, a036, a037, a038, a039, a040,
  a041, a042, a043, a044, a045, a046, a047, a048, a049, a050,
  a051, a052, a053, a054, a055, a056, a057, a058, a059, a060,
  a061, a062, a063, a064, a065, a066, a067, a068, a069, a070,
  a071, a072, a073, a074, a075, a076, a077, a078, a079, a080,
  a081, a082, a083, a084, a085, a086, a087, a088, a089, a090,
  a091, a092, a093, a094, a095, a096, a097, a098, a099, a100,
  a101, a102, a103, a104, a105, a106, a107, a108, a109, a110,
  a111, a112, a113, a114, a115, a116, a117, a118, a119, a120,
  a121, a122, a123, a124, a125, a126, a127, a128, a129, a130,
  a131, a132, a133, a134, a135, a136, a137, a138, a139, a140,
  a141, a142, a143, a144, a145, a146, a147, a148, a149, a150,
  a151, a152, a153, a154, a155, a156, a157, a158, a159, a160,
  a161, a162, a163, a164, a165, a166, a167, a168, a169, a170,
  a171, a172, a173, a174, a175, a176, a177, a178, a179, a180,
  a181, a182, a183, a184, a185, a186, a187, a188, a189, a190,
  a191, a192, a193, a194, a195, a196, a197, a198, a199, a200,
];

export const ARTICLES: ArticleRecord[] = rawArticles.map((raw) => ArticleSchema.parse(raw));

export const ARTICLE_FAQS: FaqItemRecord[] = ARTICLES.flatMap((article) =>
  article.faqs.map((f) => ({
    id: f.id,
    scope: 'site' as const,
    brandSlug: null,
    category: article.topicLabel,
    question: f.question,
    answer: f.answer,
    showOnHome: false,
  })),
);

export function getArticleBySlug(slug: string): ArticleRecord | undefined {
  return ARTICLES.find((a) => a.slug === slug);
}

export const ARTICLE_COUNTS = {
  published: ARTICLES.length,
  faqs: ARTICLE_FAQS.length,
} as const;
