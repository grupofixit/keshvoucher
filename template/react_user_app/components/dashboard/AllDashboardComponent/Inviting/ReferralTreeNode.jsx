import Image from "next/image";

const ReferralTreeNode = ({ node }) => {
  if (!node) return null;

  return (
    <li className={node.is_me ? "" : "child"}>
      {node.is_me ? (
        //Parent node layout
        <div className=" referral-tree-item-parent">
          <div className="referral-tree-card tree-parent">
            <div className="thumb">
              <Image
                src={node.avatar}
                alt={node.name}
                width={100}
                unoptimized
                height={100}
              />
            </div>
            <div className="content">
              <h5 className="title">Me ({node.name})</h5>
            </div>
          </div>

          {node.children && node.children.length > 0 && (
            <ul>
              {node.children.map((child) => (
                <ReferralTreeNode
                  key={child.id || Math.random()}
                  node={child}
                />
              ))}
            </ul>
          )}
        </div>
      ) : (
        // Child nodes layout (same as before)
        <div className="referral-tree-item tree-children">
          <div className="referral-tree-card-inner">
            <div className="referral-tree-card">
              <div className="thumb">
                <img
                  src={node.avatar || "/default-avatar.png"}
                  alt={node.name || "User"}
                />
              </div>
              <div className="content">
                <h5 className="title">{node.name}</h5>
                <p className="info">Deposit 50, Invest $0, ROI Profit $0</p>
              </div>
            </div>
          </div>

          {node.children && node.children.length > 0 && (
            <ul>
              {node.children.map((child) => (
                <ReferralTreeNode
                  key={child.id || Math.random()}
                  node={child}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
};

export default ReferralTreeNode;
