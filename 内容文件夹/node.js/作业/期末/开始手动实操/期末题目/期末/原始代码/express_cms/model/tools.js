const multer = require('multer');
const path = require('path');
const sd = require('silly-datetime');
const mkdirp = require('mkdirp');
const md5 = require('md5');

let tools={
    multer(){

        var storage = multer.diskStorage({
            //配置上传的目录
            destination: async (req, file, cb)=>{
                // 实现代码
            },
            //修改上传后的文件名
            filename: (req, file, cb)=> {
               //实现代码
            }
        })
        
        var upload = multer({ storage: storage })
        // let upload=null;
        return upload;
        
    },
    md5(str){
        return md5(str)
    },
    getUnix(){
        var d=new Date()
        return d.getTime()
    }
}

module.exports=tools