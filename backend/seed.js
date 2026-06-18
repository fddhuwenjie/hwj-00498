const { db } = require('./db');

function seedDatabase() {
  const herbCount = db.prepare('SELECT COUNT(*) as count FROM herbs').get().count;
  if (herbCount > 0) {
    console.log('数据库已有数据，跳过预置');
    return;
  }

  const insertHerb = db.prepare(`
    INSERT INTO herbs (name, alias, nature, meridians, effects, contraindications, min_dose, max_dose, stock, price, supplier, batch_no, expiry_date, threshold)
    VALUES (@name, @alias, @nature, @meridians, @effects, @contraindications, @min_dose, @max_dose, @stock, @price, @supplier, @batch_no, @expiry_date, @threshold)
  `);

  const herbs = [
    { name: '人参', alias: '棒槌、神草', nature: '甘、微苦，微温', meridians: '脾、肺、心、肾经', effects: '大补元气，复脉固脱，补脾益肺，生津养血，安神益智', contraindications: '实证、热证而正气不虚者忌服。反藜芦，畏五灵脂，恶皂荚', min_dose: 3, max_dose: 9, stock: 250, price: 12.5, supplier: '长白山药材公司', batch_no: 'RC20250101', expiry_date: '2027-06-30', threshold: 50 },
    { name: '黄芪', alias: '绵芪、黄耆', nature: '甘，微温', meridians: '脾、肺经', effects: '补气升阳，固表止汗，利水消肿，生津养血，行滞通痹', contraindications: '表实邪盛，气滞湿阻，食积停滞，痈疽初起或溃后热毒尚盛等实证，以及阴虚阳亢者，均须禁服', min_dose: 9, max_dose: 30, stock: 500, price: 2.8, supplier: '内蒙古药材基地', batch_no: 'HQ20250215', expiry_date: '2027-12-31', threshold: 100 },
    { name: '白术', alias: '于术、冬术', nature: '苦、甘，温', meridians: '脾、胃经', effects: '健脾益气，燥湿利水，止汗，安胎', contraindications: '阴虚内热、津液亏耗者慎服；胃胀腹胀、气滞闷胀者忌服', min_dose: 6, max_dose: 12, stock: 300, price: 1.8, supplier: '浙江于潜药材', batch_no: 'BZ20250301', expiry_date: '2027-09-30', threshold: 80 },
    { name: '茯苓', alias: '云苓、松苓', nature: '甘、淡，平', meridians: '心、肺、脾、肾经', effects: '利水渗湿，健脾，宁心', contraindications: '虚寒精滑或气虚下陷者忌服', min_dose: 9, max_dose: 15, stock: 400, price: 1.5, supplier: '云南药材公司', batch_no: 'FL20250120', expiry_date: '2027-08-15', threshold: 100 },
    { name: '甘草', alias: '国老、甜草', nature: '甘，平', meridians: '心、肺、脾、胃经', effects: '补脾益气，清热解毒，祛痰止咳，缓急止痛，调和诸药', contraindications: '湿盛胀满、水肿者不宜用。不宜与海藻、京大戟、红大戟、甘遂、芫花同用', min_dose: 2, max_dose: 10, stock: 600, price: 0.8, supplier: '内蒙古甘草基地', batch_no: 'GC20250228', expiry_date: '2027-11-30', threshold: 150 },
    { name: '当归', alias: '秦归、云归', nature: '甘、辛，温', meridians: '肝、心、脾经', effects: '补血活血，调经止痛，润肠通便', contraindications: '湿阻中满及大便溏泄者慎服', min_dose: 6, max_dose: 12, stock: 350, price: 3.2, supplier: '甘肃岷县药材', batch_no: 'DG20250110', expiry_date: '2027-05-20', threshold: 80 },
    { name: '川芎', alias: '芎䓖、香果', nature: '辛，温', meridians: '肝、胆、心包经', effects: '活血行气，祛风止痛', contraindications: '阴虚火旺，上盛下虚及气弱之人忌服', min_dose: 3, max_dose: 10, stock: 280, price: 2.5, supplier: '四川都江堰药材', batch_no: 'CX20250305', expiry_date: '2027-07-10', threshold: 70 },
    { name: '白芍', alias: '白芍药、金芍药', nature: '苦、酸，微寒', meridians: '肝、脾经', effects: '养血调经，敛阴止汗，柔肝止痛，平抑肝阳', contraindications: '虚寒腹痛泄泻者慎服。反藜芦', min_dose: 6, max_dose: 15, stock: 320, price: 1.6, supplier: '安徽亳州药材', batch_no: 'BS20250218', expiry_date: '2027-10-05', threshold: 80 },
    { name: '熟地黄', alias: '熟地、大熟地', nature: '甘，微温', meridians: '肝、肾经', effects: '补血滋阴，益精填髓', contraindications: '脾胃虚弱，气滞痰多，腹满便溏者忌服', min_dose: 9, max_dose: 15, stock: 200, price: 2.8, supplier: '河南焦作药材', batch_no: 'SD20250125', expiry_date: '2027-09-20', threshold: 50 },
    { name: '生地黄', alias: '生地、干地黄', nature: '甘、苦，寒', meridians: '心、肝、肾经', effects: '清热凉血，养阴生津', contraindications: '脾虚泄泻、胃虚食少、胸膈多痰者慎服', min_dose: 9, max_dose: 15, stock: 220, price: 2.0, supplier: '河南焦作药材', batch_no: 'SDE20250210', expiry_date: '2027-08-25', threshold: 60 },
    { name: '麦冬', alias: '麦门冬、沿阶草', nature: '甘、微苦，微寒', meridians: '心、肺、胃经', effects: '养阴生津，润肺清心', contraindications: '凡脾胃虚寒泄泻，胃有痰饮湿浊及暴感风寒咳嗽者均忌服', min_dose: 6, max_dose: 12, stock: 260, price: 3.5, supplier: '四川三台药材', batch_no: 'MD20250115', expiry_date: '2027-06-15', threshold: 70 },
    { name: '五味子', alias: '五梅子、山花椒', nature: '酸、甘，温', meridians: '肺、心、肾经', effects: '收敛固涩，益气生津，补肾宁心', contraindications: '外有表邪，内有实热，或咳嗽初起、痧疹初发者忌服', min_dose: 2, max_dose: 6, stock: 180, price: 4.2, supplier: '东北药材基地', batch_no: 'WZ20250220', expiry_date: '2027-11-10', threshold: 40 },
    { name: '半夏', alias: '地文、守田', nature: '辛，温；有毒', meridians: '脾、胃、肺经', effects: '燥湿化痰，降逆止呕，消痞散结', contraindications: '不宜与川乌、制川乌、草乌、制草乌、附子同用。阴虚燥咳、津伤口渴、血证及燥痰者禁服', min_dose: 3, max_dose: 9, stock: 240, price: 2.2, supplier: '四川安岳药材', batch_no: 'BX20250310', expiry_date: '2027-12-05', threshold: 60 },
    { name: '陈皮', alias: '橘皮、贵老', nature: '苦、辛，温', meridians: '肺、脾经', effects: '理气健脾，燥湿化痰', contraindications: '气虚体燥、阴虚燥咳、吐血及内有实热者慎服', min_dose: 3, max_dose: 10, stock: 450, price: 0.9, supplier: '广东新会陈皮', batch_no: 'CP20250105', expiry_date: '2028-01-15', threshold: 100 },
    { name: '枳实', alias: '鹅眼枳实', nature: '苦、辛、酸，微寒', meridians: '脾、胃经', effects: '破气消积，化痰散痞', contraindications: '孕妇慎用', min_dose: 3, max_dose: 10, stock: 200, price: 1.8, supplier: '江西清江药材', batch_no: 'ZS20250201', expiry_date: '2027-09-15', threshold: 50 },
    { name: '木香', alias: '广木香、云木香', nature: '辛、苦，温', meridians: '脾、胃、大肠、三焦、胆经', effects: '行气止痛，健脾消食', contraindications: '阴虚津液不足者慎服', min_dose: 3, max_dose: 6, stock: 190, price: 3.8, supplier: '云南丽江药材', batch_no: 'MX20250130', expiry_date: '2027-07-20', threshold: 50 },
    { name: '香附', alias: '香附子、雷公头', nature: '辛、微苦、微甘，平', meridians: '肝、脾、三焦经', effects: '疏肝解郁，理气宽中，调经止痛', contraindications: '凡气虚无滞、阴虚血热者忌服', min_dose: 6, max_dose: 10, stock: 230, price: 2.0, supplier: '山东菏泽药材', batch_no: 'XF20250225', expiry_date: '2027-10-20', threshold: 60 },
    { name: '柴胡', alias: '北柴胡、南柴胡', nature: '辛、苦，微寒', meridians: '肝、胆经', effects: '和解表里，疏肝升阳', contraindications: '真阴亏损，肝阳上升者忌服', min_dose: 3, max_dose: 10, stock: 270, price: 1.9, supplier: '河北承德药材', batch_no: 'CH20250315', expiry_date: '2027-08-30', threshold: 70 },
    { name: '黄芩', alias: '山茶根、土金茶根', nature: '苦，寒', meridians: '肺、胆、脾、大肠、小肠经', effects: '清热燥湿，泻火解毒，止血，安胎', contraindications: '脾胃虚寒者不宜使用', min_dose: 3, max_dose: 10, stock: 290, price: 2.1, supplier: '山西浑源药材', batch_no: 'HQ20250205', expiry_date: '2027-11-25', threshold: 70 },
    { name: '黄连', alias: '味连、川连', nature: '苦，寒', meridians: '心、脾、胃、肝、胆、大肠经', effects: '清热燥湿，泻火解毒', contraindications: '胃虚呕恶，脾虚泄泻，五更肾泻，均应慎服', min_dose: 2, max_dose: 5, stock: 160, price: 8.5, supplier: '四川黄连基地', batch_no: 'HL20250112', expiry_date: '2027-06-25', threshold: 40 },
    { name: '黄柏', alias: '黄檗、川黄柏', nature: '苦，寒', meridians: '肾、膀胱经', effects: '清热燥湿，泻火除蒸，解毒疗疮', contraindications: '脾虚泄泻，胃弱食少者忌服', min_dose: 3, max_dose: 12, stock: 210, price: 2.4, supplier: '四川雅安药材', batch_no: 'HB20250212', expiry_date: '2027-09-05', threshold: 50 },
    { name: '金银花', alias: '忍冬花、双花', nature: '甘，寒', meridians: '肺、心、胃经', effects: '清热解毒，疏散风热', contraindications: '脾胃虚寒及气虚疮疡脓清者忌服', min_dose: 6, max_dose: 15, stock: 340, price: 3.2, supplier: '山东平邑药材', batch_no: 'JYH20250308', expiry_date: '2027-07-15', threshold: 80 },
    { name: '连翘', alias: '连壳、青翘', nature: '苦，微寒', meridians: '肺、心、小肠经', effects: '清热解毒，消肿散结，疏散风热', contraindications: '脾胃虚弱，气虚发热，痈疽已溃、脓稀色淡者忌服', min_dose: 6, max_dose: 15, stock: 310, price: 2.8, supplier: '山西连翘基地', batch_no: 'LQ20250218', expiry_date: '2027-10-10', threshold: 70 },
    { name: '板蓝根', alias: '靛青根、蓝靛根', nature: '苦，寒', meridians: '心、胃经', effects: '清热解毒，凉血利咽', contraindications: '体虚而无实火热毒者忌服，脾胃虚寒者慎用', min_dose: 9, max_dose: 15, stock: 380, price: 1.2, supplier: '安徽亳州药材', batch_no: 'BLG20250122', expiry_date: '2027-08-20', threshold: 90 },
    { name: '薄荷', alias: '银丹草、夜息香', nature: '辛，凉', meridians: '肺、肝经', effects: '疏散风热，清利头目，利咽，透疹，疏肝行气', contraindications: '体虚多汗者不宜使用', min_dose: 3, max_dose: 6, stock: 250, price: 1.0, supplier: '江苏薄荷基地', batch_no: 'BH20250228', expiry_date: '2027-06-30', threshold: 60 },
    { name: '菊花', alias: '甘菊、家菊', nature: '甘、苦，微寒', meridians: '肺、肝经', effects: '疏散风热，平抑肝阳，清肝明目，清热解毒', contraindications: '气虚胃寒，食少泄泻之病，宜少用之', min_dose: 5, max_dose: 10, stock: 420, price: 1.5, supplier: '浙江桐乡菊花', batch_no: 'JH20250312', expiry_date: '2027-09-25', threshold: 100 },
    { name: '桑叶', alias: '家桑、荆桑', nature: '甘、苦，寒', meridians: '肺、肝经', effects: '疏散风热，清肺润燥，清肝明目', contraindications: '不良反应少见。虚寒者忌用', min_dose: 5, max_dose: 10, stock: 360, price: 0.8, supplier: '江苏蚕桑基地', batch_no: 'SY20250118', expiry_date: '2027-11-15', threshold: 90 },
    { name: '桂枝', alias: '柳桂、嫩桂枝', nature: '辛、甘，温', meridians: '心、肺、膀胱经', effects: '发汗解肌，温通经脉，助阳化气，平冲降气', contraindications: '温热病及阴虚阳盛之证、血证、孕妇忌服', min_dose: 3, max_dose: 10, stock: 280, price: 1.2, supplier: '广西桂枝基地', batch_no: 'GZ20250208', expiry_date: '2027-07-30', threshold: 70 },
    { name: '麻黄', alias: '龙沙、卑相', nature: '辛、微苦，温', meridians: '肺、膀胱经', effects: '发汗散寒，宣肺平喘，利水消肿', contraindications: '体虚自汗、盗汗、虚喘及阴虚阳亢者禁服。高血压、心脏病患者慎用', min_dose: 2, max_dose: 10, stock: 220, price: 1.5, supplier: '内蒙古麻黄基地', batch_no: 'MH20250128', expiry_date: '2027-12-20', threshold: 50 },
    { name: '石膏', alias: '细理石、软石膏', nature: '甘、辛，大寒', meridians: '肺、胃经', effects: '清热泻火，除烦止渴', contraindications: '凡阳虚寒证，脾胃虚弱及血虚、阴虚发热者慎用', min_dose: 15, max_dose: 60, stock: 500, price: 0.5, supplier: '湖北石膏矿', batch_no: 'SG20250302', expiry_date: '2028-03-31', threshold: 150 }
  ];

  const herbIds = [];
  const herbMap = {};
  for (const herb of herbs) {
    const info = insertHerb.run(herb);
    herbIds.push(info.lastInsertRowid);
    herbMap[herb.name] = info.lastInsertRowid;
  }

  const insertFormula = db.prepare(`
    INSERT INTO formulas (name, symptoms, decoction_method, frequency, notes)
    VALUES (@name, @symptoms, @decoction_method, @frequency, @notes)
  `);

  const insertFormulaHerb = db.prepare(`
    INSERT INTO formula_herbs (formula_id, herb_id, dose)
    VALUES (?, ?, ?)
  `);

  const formulas = [
    {
      name: '四君子汤',
      symptoms: '脾胃气虚证。面色萎白，语声低微，气短乏力，食少便溏，舌淡苔白，脉虚弱',
      decoction_method: '水煎服。先浸泡30分钟，大火煮沸后转小火煎煮30分钟，取汁200ml。二煎20分钟，取汁200ml，混合后分服',
      frequency: '每日1剂，分早晚温服',
      notes: '具有益气健脾之功效。主治脾胃气虚证',
      herbs: [
        { name: '人参', dose: 9 },
        { name: '白术', dose: 9 },
        { name: '茯苓', dose: 9 },
        { name: '甘草', dose: 6 }
      ]
    },
    {
      name: '四物汤',
      symptoms: '营血虚滞证。心悸失眠，头晕目眩，面色无华，妇人月经不调，经少或经闭，脐腹作痛',
      decoction_method: '水煎服。浸泡30分钟，大火煮沸后小火煎煮30分钟，取汁200ml。二煎20分钟，取汁200ml，混合',
      frequency: '每日1剂，分2次温服',
      notes: '补血调血。主治营血虚滞证',
      herbs: [
        { name: '熟地黄', dose: 12 },
        { name: '当归', dose: 9 },
        { name: '白芍', dose: 9 },
        { name: '川芎', dose: 6 }
      ]
    },
    {
      name: '八珍汤',
      symptoms: '气血两虚证。面色苍白或萎黄，头晕耳眩，四肢倦怠，气短懒言，心悸怔忡，饮食减少',
      decoction_method: '水煎服。加生姜三片，大枣五枚，浸泡30分钟，大火煮沸后小火煎煮40分钟',
      frequency: '每日1剂，分早晚服用',
      notes: '益气补血。主治气血两虚证',
      herbs: [
        { name: '人参', dose: 9 },
        { name: '白术', dose: 9 },
        { name: '茯苓', dose: 9 },
        { name: '甘草', dose: 6 },
        { name: '熟地黄', dose: 12 },
        { name: '当归', dose: 9 },
        { name: '白芍', dose: 9 },
        { name: '川芎', dose: 6 }
      ]
    },
    {
      name: '小柴胡汤',
      symptoms: '伤寒少阳证。往来寒热，胸胁苦满，默默不欲饮食，心烦喜呕，口苦，咽干，目眩',
      decoction_method: '水煎服。浸泡30分钟，大火煮沸后小火煎煮30分钟，去滓再煎',
      frequency: '每日1剂，分3次温服',
      notes: '和解少阳。主治伤寒少阳证',
      herbs: [
        { name: '柴胡', dose: 12 },
        { name: '黄芩', dose: 9 },
        { name: '人参', dose: 6 },
        { name: '半夏', dose: 9 },
        { name: '甘草', dose: 6 }
      ]
    },
    {
      name: '桂枝汤',
      symptoms: '外感风寒表虚证。头痛发热，汗出恶风，鼻鸣干呕，苔白不渴，脉浮缓或浮弱',
      decoction_method: '水煎服。浸泡20分钟，大火煮沸后小火煎煮25分钟，取汁温服',
      frequency: '每日1剂，分3次服。服后少啜热稀粥，覆被取微汗',
      notes: '解肌发表，调和营卫。主治外感风寒表虚证',
      herbs: [
        { name: '桂枝', dose: 9 },
        { name: '白芍', dose: 9 },
        { name: '甘草', dose: 6 }
      ]
    },
    {
      name: '麻黄汤',
      symptoms: '外感风寒表实证。恶寒发热，头身疼痛，无汗而喘，舌苔薄白，脉浮紧',
      decoction_method: '水煎服。先煮麻黄，去上沫，再纳诸药煎煮',
      frequency: '每日1剂，分温3服。取微汗，不可大汗',
      notes: '发汗解表，宣肺平喘。主治外感风寒表实证',
      herbs: [
        { name: '麻黄', dose: 9 },
        { name: '桂枝', dose: 6 },
        { name: '甘草', dose: 3 }
      ]
    },
    {
      name: '白虎汤',
      symptoms: '气分热盛证。壮热面赤，烦渴引饮，汗出恶热，脉洪大有力',
      decoction_method: '水煎服。石膏先煎30分钟，再纳诸药同煎',
      frequency: '每日1剂，分3次温服',
      notes: '清热生津。主治阳明气分热盛证',
      herbs: [
        { name: '石膏', dose: 50 },
        { name: '甘草', dose: 6 },
        { name: '生地黄', dose: 12 },
        { name: '麦冬', dose: 9 }
      ]
    },
    {
      name: '银翘散',
      symptoms: '温病初起。发热，微恶风寒，无汗或有汗不畅，头痛口渴，咳嗽咽痛，舌尖红，苔薄白或薄黄',
      decoction_method: '水煎服。香气大出即取服，勿过煮。薄荷后下',
      frequency: '每日1剂，分3-4次温服',
      notes: '辛凉透表，清热解毒。主治温病初起',
      herbs: [
        { name: '金银花', dose: 15 },
        { name: '连翘', dose: 15 },
        { name: '薄荷', dose: 6 },
        { name: '甘草', dose: 5 },
        { name: '桑叶', dose: 9 },
        { name: '菊花', dose: 9 }
      ]
    }
  ];

  const formulaIds = [];
  for (const formula of formulas) {
    const herbs = formula.herbs;
    delete formula.herbs;
    const info = insertFormula.run(formula);
    const formulaId = info.lastInsertRowid;
    formulaIds.push(formulaId);
    
    for (const h of herbs) {
      const herbId = herbMap[h.name];
      if (herbId) {
        insertFormulaHerb.run(formulaId, herbId, h.dose);
      }
    }
  }

  const insertPatient = db.prepare(`
    INSERT INTO patients (name, age, gender, phone, address, medical_history)
    VALUES (@name, @age, @gender, @phone, @address, @medical_history)
  `);

  const patients = [
    { name: '张三', age: 45, gender: '男', phone: '13800138001', address: '北京市朝阳区', medical_history: '高血压病史5年' },
    { name: '李四', age: 32, gender: '女', phone: '13800138002', address: '北京市海淀区', medical_history: '慢性胃炎3年' },
    { name: '王五', age: 58, gender: '男', phone: '13800138003', address: '北京市西城区', medical_history: '糖尿病8年' },
    { name: '赵六', age: 28, gender: '女', phone: '13800138004', address: '北京市东城区', medical_history: '月经不调2年' },
    { name: '孙七', age: 65, gender: '男', phone: '13800138005', address: '北京市丰台区', medical_history: '慢性支气管炎10年' },
    { name: '周八', age: 40, gender: '女', phone: '13800138006', address: '北京市石景山区', medical_history: '失眠症3年' },
    { name: '吴九', age: 50, gender: '男', phone: '13800138007', address: '北京市通州区', medical_history: '脂肪肝5年' },
    { name: '郑十', age: 35, gender: '女', phone: '13800138008', address: '北京市顺义区', medical_history: '过敏性鼻炎6年' },
    { name: '陈十一', age: 22, gender: '男', phone: '13800138009', address: '北京市昌平区', medical_history: '无特殊病史' },
    { name: '刘十二', age: 72, gender: '女', phone: '13800138010', address: '北京市大兴区', medical_history: '冠心病、高血脂' }
  ];

  const patientIds = [];
  for (const p of patients) {
    const info = insertPatient.run(p);
    patientIds.push(info.lastInsertRowid);
  }

  const insertPrescription = db.prepare(`
    INSERT INTO prescriptions (patient_id, formula_id, chief_complaint, diagnosis, total_dose, total_cost, status, created_at)
    VALUES (@patient_id, @formula_id, @chief_complaint, @diagnosis, @total_dose, @total_cost, @status, @created_at)
  `);

  const insertPrescriptionHerb = db.prepare(`
    INSERT INTO prescription_herbs (prescription_id, herb_id, herb_name, dose, price, is_modified, dose_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertDecoction = db.prepare(`
    INSERT INTO decoctions (prescription_id, soak_time, first_boil_time, second_boil_time, heat_level, output_volume, operator, start_time, finish_time, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertFollowUp = db.prepare(`
    INSERT INTO follow_ups (prescription_id, patient_id, symptom_change, score, has_adverse_reaction, adverse_reaction_detail, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const getHerb = db.prepare('SELECT * FROM herbs WHERE id = ?');
  const getFormulaHerbs = db.prepare('SELECT fh.*, h.name, h.price, h.min_dose, h.max_dose FROM formula_herbs fh JOIN herbs h ON fh.herb_id = h.id WHERE fh.formula_id = ?');

  const prescriptionTemplates = [
    { patientIdx: 0, formulaIdx: 0, complaint: '食欲不振，神疲乏力', diagnosis: '脾胃气虚证', status: 'completed', daysAgo: 15, decoctionStatus: 'picked', hasFollowUp: true },
    { patientIdx: 1, formulaIdx: 2, complaint: '头晕乏力，面色苍白', diagnosis: '气血两虚证', status: 'completed', daysAgo: 10, decoctionStatus: 'picked', hasFollowUp: true },
    { patientIdx: 2, formulaIdx: 1, complaint: '口渴多饮，倦怠乏力', diagnosis: '气阴两虚', status: 'completed', daysAgo: 8, decoctionStatus: 'completed', hasFollowUp: false },
    { patientIdx: 3, formulaIdx: 1, complaint: '月经后期，量少色淡', diagnosis: '血虚证', status: 'completed', daysAgo: 20, decoctionStatus: 'picked', hasFollowUp: true },
    { patientIdx: 4, formulaIdx: 6, complaint: '咳嗽痰多，胸闷气喘', diagnosis: '痰热壅肺', status: 'pending', daysAgo: 3, decoctionStatus: 'pending_material', hasFollowUp: false },
    { patientIdx: 5, formulaIdx: 0, complaint: '失眠多梦，心悸健忘', diagnosis: '心脾两虚', status: 'completed', daysAgo: 25, decoctionStatus: 'picked', hasFollowUp: true },
    { patientIdx: 6, formulaIdx: 3, complaint: '胸胁胀满，口苦咽干', diagnosis: '少阳证', status: 'completed', daysAgo: 12, decoctionStatus: 'completed', hasFollowUp: false },
    { patientIdx: 7, formulaIdx: 7, complaint: '鼻塞流涕，发热头痛', diagnosis: '风热感冒', status: 'completed', daysAgo: 5, decoctionStatus: 'boiling', hasFollowUp: false },
    { patientIdx: 8, formulaIdx: 4, complaint: '汗出恶风，周身酸楚', diagnosis: '风寒表虚证', status: 'pending', daysAgo: 1, decoctionStatus: 'pending_decoction', hasFollowUp: false },
    { patientIdx: 9, formulaIdx: 2, complaint: '胸闷心悸，气短乏力', diagnosis: '气血两虚', status: 'completed', daysAgo: 30, decoctionStatus: 'picked', hasFollowUp: true },
    { patientIdx: 0, formulaIdx: 3, complaint: '头晕目眩，胸胁苦满', diagnosis: '肝胆郁热', status: 'completed', daysAgo: 45, decoctionStatus: 'picked', hasFollowUp: true },
    { patientIdx: 1, formulaIdx: 0, complaint: '脘腹胀满，食少便溏', diagnosis: '脾虚湿盛', status: 'pending', daysAgo: 2, decoctionStatus: 'pending_material', hasFollowUp: false },
    { patientIdx: 4, formulaIdx: 5, complaint: '恶寒发热，无汗咳喘', diagnosis: '风寒表实证', status: 'completed', daysAgo: 18, decoctionStatus: 'completed', hasFollowUp: false },
    { patientIdx: 6, formulaIdx: 0, complaint: '肢体倦怠，少气懒言', diagnosis: '脾气虚证', status: 'completed', daysAgo: 35, decoctionStatus: 'picked', hasFollowUp: true },
    { patientIdx: 2, formulaIdx: 6, complaint: '壮热烦渴，大汗出', diagnosis: '阳明热盛', status: 'pending', daysAgo: 0, decoctionStatus: 'pending_decoction', hasFollowUp: false }
  ];

  const operators = ['李药师', '王药师', '张药师', '陈药师'];

  for (let i = 0; i < prescriptionTemplates.length; i++) {
    const tpl = prescriptionTemplates[i];
    const patientId = patientIds[tpl.patientIdx];
    const formulaId = formulaIds[tpl.formulaIdx];
    const formulaHerbs = getFormulaHerbs.all(formulaId);

    let totalDose = 0;
    let totalCost = 0;
    const herbDetails = [];

    for (const fh of formulaHerbs) {
      let dose = fh.dose;
      let isModified = 0;
      let doseReason = null;

      if (i % 5 === 0 && fh.min_dose) {
        dose = fh.max_dose * 1.2;
        isModified = 1;
        doseReason = '病情较重，需加大剂量';
      }

      const cost = dose * fh.price;
      totalDose += dose;
      totalCost += cost;
      herbDetails.push({
        herb_id: fh.herb_id,
        herb_name: fh.name,
        dose,
        price: fh.price,
        is_modified: isModified,
        dose_reason: doseReason
      });
    }

    const daysAgo = tpl.daysAgo;
    const createdDate = new Date();
    createdDate.setDate(createdDate.getDate() - daysAgo);
    const createdAt = createdDate.toISOString().slice(0, 19).replace('T', ' ');

    const prescriptionInfo = insertPrescription.run({
      patient_id: patientId,
      formula_id: formulaId,
      chief_complaint: tpl.complaint,
      diagnosis: tpl.diagnosis,
      total_dose: totalDose,
      total_cost: totalCost.toFixed(2),
      status: tpl.status,
      created_at: createdAt
    });

    const prescriptionId = prescriptionInfo.lastInsertRowid;

    for (const hd of herbDetails) {
      insertPrescriptionHerb.run(
        prescriptionId,
        hd.herb_id,
        hd.herb_name,
        hd.dose,
        hd.price,
        hd.is_modified,
        hd.dose_reason
      );
    }

    const decoctionStatuses = {
      'pending_material': '待配药',
      'pending_decoction': '待煎煮',
      'boiling': '煎煮中',
      'completed': '已完成',
      'picked': '已领取'
    };

    let startTime = null;
    let finishTime = null;
    let outputVolume = null;
    const operator = tpl.decoctionStatus !== 'pending_material' ? operators[i % operators.length] : null;

    if (tpl.decoctionStatus === 'boiling' || tpl.decoctionStatus === 'completed' || tpl.decoctionStatus === 'picked') {
      const startDate = new Date(createdAt);
      startDate.setHours(startDate.getHours() + 1);
      startTime = startDate.toISOString().slice(0, 19).replace('T', ' ');
    }

    if (tpl.decoctionStatus === 'completed' || tpl.decoctionStatus === 'picked') {
      const finishDate = new Date(createdAt);
      finishDate.setHours(finishDate.getHours() + 2);
      finishTime = finishDate.toISOString().slice(0, 19).replace('T', ' ');
      outputVolume = 400;
    }

    insertDecoction.run(
      prescriptionId,
      30,
      30,
      20,
      'medium',
      outputVolume,
      operator,
      startTime,
      finishTime,
      tpl.decoctionStatus,
      tpl.decoctionStatus === 'completed' ? '正常煎煮完成' : null
    );

    if (tpl.hasFollowUp) {
      const followUpDate = new Date(createdAt);
      followUpDate.setDate(followUpDate.getDate() + 7);
      
      const scores = [7, 8, 6, 9, 5];
      const changes = [
        '症状明显改善，食欲增加',
        '有所好转，乏力减轻',
        '部分症状缓解',
        '疗效显著，基本恢复',
        '症状略有改善'
      ];
      
      const scoreIdx = i % scores.length;
      const hasAdverse = i % 7 === 0 ? 1 : 0;
      
      insertFollowUp.run(
        prescriptionId,
        patientId,
        changes[scoreIdx],
        scores[scoreIdx],
        hasAdverse,
        hasAdverse ? '轻微恶心，饭后服用可缓解' : null,
        '建议继续调理'
      );
    }
  }

  console.log('数据预置完成：');
  console.log(`  药材：${herbs.length} 味`);
  console.log(`  方剂：${formulas.length} 个`);
  console.log(`  患者：${patients.length} 位`);
  console.log(`  处方：${prescriptionTemplates.length} 张`);
  console.log(`  煎煮记录：${prescriptionTemplates.length} 条`);
}

module.exports = { seedDatabase };
