const multer = require('multer');
const path = require('path');
const sd = require('silly-datetime');
const mkdirp = require('mkdirp');
const md5 = require('md5');

let tools = {
    multer() {

        var storage = multer.diskStorage({
            //配置上传的目录
            destination: async (req, file, cb) => {
                // 实现代码
                // 获取当前日期
                const date = sd.format(new Date(), 'YYYY-MM-DD');
                // 获取存储目录地址——相对地址
                const filePath = path.join('static/upload', date);
                // 创建目录
                await mkdirp(filePath);

                cb(null, filePath);

            },
            //修改上传后的文件名
            filename: (req, file, cb) => {
                //实现代码
                // 以时间命名，精确到秒
                const date = sd.format(new Date(), 'YYYY-MM-DD HH时mm分ss秒')

                // 获取后缀
                const ext = path.extname(file.originalname);

                // 传回
                cb(null, `${date}${ext}`)
            }
        })

        var upload = multer({storage: storage})
        // let upload=null;
        return upload;

    },
    md5(str) {
        return md5(str)
    },
    getUnix() {
        var d = new Date()
        return d.getTime()
    }
}

module.exports = tools