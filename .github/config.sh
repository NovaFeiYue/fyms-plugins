# 两个工作流都读这里。把 .github 复制到自己的仓库时，只用改 REPO_NAME。

# 用户在「仓库」里看到的名字。
REPO_NAME="FYMS 官方插件"

# 用来检查和打包的 FYMS 镜像，要带 fyms plugin 命令。
# 正式版还没有这个命令，先用固定的标签；带它的正式版发布后改回 latest，docs/quickstart.md 里的一起改。
FYMS_IMAGE="${FYMS_IMAGE:-renzhengfei/fyms:sha-d53cec8}"
