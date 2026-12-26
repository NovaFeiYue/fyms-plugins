# 两个工作流都读这里。把 .github 复制到自己的仓库时，只用改 REPO_NAME。

# 用户在「仓库」里看到的名字。
REPO_NAME="FYMS 官方插件"

# 用来检查和打包的 FYMS 镜像，要带 fyms plugin 命令。
# 正式版还没有这个命令，先用固定的标签；带它的正式版发布后换成它，docs/quickstart.md 里的一起改。
# 后面的 sha256 是镜像内容的摘要，标签被改指到别的镜像时用不了，换镜像时一起换。查摘要：docker buildx imagetools inspect 镜像:标签
# 要先用别的镜像时，在仓库的 Settings → Secrets → Actions 里加密钥 FYMS_IMAGE，工作流会用它，写法和下面一样，要带摘要；删掉就回到下面这个。
FYMS_IMAGE="${FYMS_IMAGE:-renzhengfei/fyms:sha-13bc59a@sha256:0cd5f39546b2b8c8bf58573d33d1cfedac06c9ce6e12a18e7fa228a9a52a66c3}"
