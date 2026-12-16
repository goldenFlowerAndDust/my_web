/* 创建数据库  */
CREATE DATABASE if not exists DuDaInfo DEFAULT CHARACTER SET utf8;

/* 指定默认数据库  */
USE DuDaInfo;



SET FOREIGN_KEY_CHECKS=0;

-- ----------------------------
-- Table structure for admin
-- ----------------------------
DROP TABLE IF EXISTS `admin`;
CREATE TABLE `admin` (
  `user_id` smallint(5) unsigned NOT NULL AUTO_INCREMENT,
  `user_name` varchar(60) NOT NULL DEFAULT '',
  `email` varchar(60) NOT NULL DEFAULT '',
  `password` varchar(32) NOT NULL DEFAULT '',
  `action_list` text NOT NULL,
  `add_time` int(11) NOT NULL DEFAULT 0,
  `last_login` int(11) NOT NULL DEFAULT 0,
  `last_ip` varchar(15) NOT NULL DEFAULT '',
  PRIMARY KEY (`user_id`)
) ENGINE=MyISAM AUTO_INCREMENT=2 DEFAULT CHARSET=utf8;

-- ----------------------------
-- Records of admin
-- ----------------------------
INSERT INTO `admin` VALUES ('1', 'admin', '', 'e10adc3949ba59abbe56e057f20f883e', 'ALL', '1525579374', '1525579396', '127.0.0.1');

-- ----------------------------
-- Table structure for config
-- ----------------------------
DROP TABLE IF EXISTS `config`;
CREATE TABLE `config` (
  `name` varchar(80) NOT NULL,
  `value` text NOT NULL,
  `type` varchar(10) NOT NULL DEFAULT '',
  `sort` tinyint(3) unsigned NOT NULL DEFAULT 1
) ENGINE=MyISAM DEFAULT CHARSET=utf8;


-- ----------------------------
-- Table structure for news
-- ----------------------------
DROP TABLE IF EXISTS `news`;
CREATE TABLE `news` (
  `id` mediumint(8) unsigned NOT NULL AUTO_INCREMENT,
  `cat_id` smallint(5) NOT NULL DEFAULT 0,
  `title` varchar(150) NOT NULL DEFAULT '',
  `content` longtext NOT NULL,
  `image` varchar(255) NOT NULL DEFAULT '',
  `click` smallint(6) unsigned NOT NULL DEFAULT 0,
  `keywords` varchar(50) DEFAULT NULL,
  `add_time` varchar(50) DEFAULT NULL,
  `sort` tinyint(1) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=MyISAM AUTO_INCREMENT=11 DEFAULT CHARSET=utf8;

-- ----------------------------
-- Records of news
-- ----------------------------
INSERT INTO `news` VALUES ('1', '2', '党支部成员补种景观树', '党支部成员补种景观树党支部成员补种景观树<br />\r\n<br />', '', '10', '党支部活动', '2022-12-10', '0');
INSERT INTO `news` VALUES ('2', '1', '热烈祝贺我公司顺利通过省高新技术企业认定', '热烈祝贺我公司顺利通过省高新技术企业认定热烈祝贺我公司顺利通过省高新技术企业认定<br />\r\n<br />\r\n', '', '9', '企业标准认证', '2022-12-21', '0');
INSERT INTO `news` VALUES ('3', '2', '公司组织员工积极参与运动会', '公司组织员工积极参与运动会公司组织员工积极参与运动会', '', '8', '公司运动会', '2022-12-31', '0');
INSERT INTO `news` VALUES ('4', '1', '匠心专注，严格抽检中获五星好评', '匠心专注，严格抽检中获五星好评匠心专注，严格抽检中获五星好评<br />', '', '7', '抽检合格', '2023-01-22', '0');
INSERT INTO `news` VALUES ('5', '1', '企业质量诚信经营承诺书', '企业质量诚信经营承诺书企业质量诚信经营承诺书<br />', '', '11', '承诺书', '2023-02-01', '0');

-- ----------------------------
-- Table structure for news_category
-- ----------------------------
DROP TABLE IF EXISTS `news_category`;
CREATE TABLE `news_category` (
  `cat_id` smallint(5) NOT NULL AUTO_INCREMENT,
  `unique_id` varchar(30) NOT NULL DEFAULT '',
  `cat_name` varchar(255) NOT NULL DEFAULT '',
  `keywords` varchar(255) NOT NULL DEFAULT '',
  `description` varchar(255) NOT NULL DEFAULT '',
  `parent_id` smallint(5) NOT NULL DEFAULT 0,
  `sort` tinyint(1) unsigned NOT NULL DEFAULT 50,
  PRIMARY KEY (`cat_id`)
) ENGINE=MyISAM AUTO_INCREMENT=3 DEFAULT CHARSET=utf8;

-- ----------------------------
-- Records of news_category
-- ----------------------------
INSERT INTO `news_category` VALUES ('1', 'company', '行业新闻', '行业新闻', '行业最新新闻在此发布', '0', '10');
INSERT INTO `news_category` VALUES ('2', 'industry', '公司活动', '公司活动', '公司举办的各类活动', '0', '20');

-- ----------------------------
-- Table structure for page
-- ----------------------------
DROP TABLE IF EXISTS `page`;
CREATE TABLE `page` (
  `id` mediumint(8) unsigned NOT NULL AUTO_INCREMENT,
  `page_name` varchar(150) NOT NULL DEFAULT '',
  `parent_id` smallint(5) NOT NULL DEFAULT 0,
  `content` longtext NOT NULL,
  `keywords` varchar(255) NOT NULL DEFAULT '',
  `description` varchar(255) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`)
) ENGINE=MyISAM AUTO_INCREMENT=7 DEFAULT CHARSET=utf8;

-- ----------------------------
-- Records of page
-- ----------------------------
INSERT INTO `page` VALUES ('1', '公司简介', '0', '<img src=\"/images/gsjj.jpg\" ><p>都达科技股份有限公司于2010年成立于常州，距上海2小时车程，是一个技术专业化、管理科学化、人员年轻化的现代化民营企业。品质、安全、创新是我们永远追求的目标。我们秉承客户的满意就是企业发展的追求，坚持世界的也是中国的，用最安全、最优质的理念服务于我们的客户。我们坚信没有落后的产业，只有落后的产品，我们始终以创造、创新为发展方向，不断推出适合消费者的新产品！</p>\r\n\r\n					<img src=\"/images/ggjj2.jpg\" ><p>我司厂房占地面积2万多平方米，拥有全自动化生产线和无尘车间，拥有6条生产线及全套的生产检测设备。现有员工90名，其中技术人员10名，另外聘用研究员、高级工程师2名，作为公司的长期技术顾问。以成为客户满意的汽车零部件制造商为目标。所有的零件都是全新制造的。全新的高品质的控制阀能满足几乎所有的汽车空调压缩机的需求。都达通过并严格按照<strong>ISO9001：2011，IATF16949TUV</strong>\r\n						质量体系标准控制质量，拥有17种专利。保质保量和客户满意度为我们赢得了声誉和品牌价值。自动化的生产和检测设备确保所有产品出厂前都要经过严格的检测。成熟的产品研发团队和专业的实验室能确保研发的新产品满足客户的全部要求。都达自主研发的控制阀已经<em>获得国家17项实用新型专利</em></p>\r\n\r\n					<p>稳定的质量，有竞争力的成本，齐全的产品，快速的运输，所有这些都为客户满意度和业务增长提供支持。我们真诚的邀请您随时访问我们的网站和工厂。</p>', '公司简介', '企业简介');
INSERT INTO `page` VALUES ('2', '联系我们', '0', '通信地址：<br />\r\n江苏省常州市武进区，邮编：213164<br />\r\n<br />\r\n\r\n客服邮箱：<br />\r\n<span>DuDa@email.com</span><br />\r\n<br />\r\n\r\n客服电话：<br />\r\n<span>DuDa</span>咨询电话为 0519-8633XXXX。<br />\r\n客服电话工作时间：周一至周日 8:00-20:00。<br />\r\n节假日不休息，随时为您服务。<br />\r\n<br />', '联系我们', '联系我们');
INSERT INTO `page` VALUES ('3', '人才招聘', '0', '<p>任职要求:</p>\r\n<p>1．年龄25-35岁，本科及以上学历，机械设计或机电一体化专业；</p>\r\n<p>2．具有根据项目要求独立研发设计的能力；</p>\r\n<p>3．具有良好的沟通表达能力，团队协作能力与主动精神；</p>\r\n<p>4．工作积极，做事细心有条理，态度端正，团结同事。</p>', '人才招聘', '人才招聘');

-- ----------------------------
-- Table structure for product
-- ----------------------------
DROP TABLE IF EXISTS `product`;
CREATE TABLE `product` (
  `id` mediumint(8) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL DEFAULT '',
  `cat_id` smallint(5) NOT NULL DEFAULT 0,
  `size` varchar(20) DEFAULT NULL,
  `price` decimal(10,2) unsigned NOT NULL DEFAULT 0.00,
  `image` varchar(100) DEFAULT NULL,
  `content` longtext DEFAULT NULL,
  `keywords` varchar(255) DEFAULT '',
  `add_time` date DEFAULT NULL,
  `sort` tinyint(1) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=MyISAM AUTO_INCREMENT=37 DEFAULT CHARSET=utf8;

-- ----------------------------
-- Records of product
-- ----------------------------
INSERT INTO `product` VALUES ('1', 'PC008-1 BENZ.with diodeXXX', '1', '93mm', '1999.00', 'images/pro-1.jpg', 'PC008-1 BENZ.with diodeXXX', 'PC008-1 BENZ.with diode', '2022-10-11', '10');
INSERT INTO `product` VALUES ('2', 'PC008-3A', '1', '101mm', '599.00', 'images/pro-2.jpg', 'PC008-3A', 'PC008-3A', '2022-10-15', '10');
INSERT INTO `product` VALUES ('3', 'PC009-6 with diode', '2', '94mm', '1399.00', 'images/pro-3.jpg', 'PC009-6 with diode', 'PC009-6 with diode', '2022-11-15', '10');
INSERT INTO `product` VALUES ('4', 'PC009-3ZZ', '2', '101mm', '999.00', 'images/pro-4.jpg', 'PC009-3ZZ', 'PC009-3ZZ', '2022-12-31', '10');
INSERT INTO `product` VALUES ('5', 'HUAWEI Mate 50', '3', '256G', '5699.00', 'images/pro-5.png', '首款搭载超光变XMAGE影像的华为手机,开启移动影像新体验,根据场景智能选择..', 'HUAWEI Mate 50', '2023-01-01', '10');
INSERT INTO `product` VALUES ('6', 'HUAWEI Mate Xs 2', '3', '512G', '11999.00', 'images/pro-6.png', '典藏版 北斗卫星消息 鸿蒙手机', 'HUAWEI Mate Xs 2', '2023-01-15', '0');
INSERT INTO `product` VALUES ('7', 'HUAWEI MateBook', '3', '16G', '9999.00', 'images/pro-7.png', '英特尔Evo 12代酷睿 i7 16GB 1TB 14.2英寸3.1K原色全面屏 深空灰', 'HUAWEI MateBook X Pro 2022', '2023-02-01', '0');
INSERT INTO `product` VALUES ('8', '零温感智能记忆棉枕头', '4', 'HUAWEI HiLink', '339.00', 'images/pro-8.png', '智能监测睡眠分析，慢回弹记忆棉，面料亲肤透气，手机APP控制，贴合人体颈部。', '家居零温感智能记忆棉枕头RH-Z01', '2023-02-15', '0');
INSERT INTO `product` VALUES ('31', '温湿度传感器', '4', null, '88.00', 'images/pro-9.png', '汽车配件最新版PC999-888ZZZ', 'PC999-888ZZZ', '2023-03-21', '0');

-- ----------------------------
-- Table structure for product_category
-- ----------------------------
DROP TABLE IF EXISTS `product_category`;
CREATE TABLE `product_category` (
  `cat_id` smallint(5) NOT NULL AUTO_INCREMENT,
  `cat_name` varchar(255) NOT NULL DEFAULT '',
  `keywords` varchar(255) NOT NULL DEFAULT '',
  `parent_id` smallint(5) NOT NULL DEFAULT 0,
  `sort` tinyint(1) unsigned NOT NULL DEFAULT 50,
  PRIMARY KEY (`cat_id`)
) ENGINE=MyISAM AUTO_INCREMENT=6 DEFAULT CHARSET=utf8;

-- ----------------------------
-- Records of product_category
-- ----------------------------
INSERT INTO `product_category` VALUES ('1', '汽车配件', '汽车配件', '0', '10');
INSERT INTO `product_category` VALUES ('2', '轮船配件', '轮船配件', '0', '20');
INSERT INTO `product_category` VALUES ('3', '数码产品', '数码产品', '0', '30');
INSERT INTO `product_category` VALUES ('4', '家居用品', '家居用品', '0', '40');
